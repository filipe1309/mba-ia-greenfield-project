import { randomUUID } from 'node:crypto';
import {
  MAX_PROCESSING_BINDING_BYTES,
  parseProcessingBinding,
  type ProcessingBinding,
} from './processing-binding';

// Tests authored before implementation. SOURCE OFFLINE: not executed.
describe('processing binding validator', () => {
  function fixture(): ProcessingBinding {
    const videoId = randomUUID();
    const sessionId = randomUUID();
    const attemptId = randomUUID();
    return {
      version: 1,
      attemptId,
      payload: {
        version: 1,
        videoId,
        generation: 1,
        outboxId: randomUUID(),
        originalKey: `original/${videoId}`,
      },
      execution: null,
      workspace: {
        root: '/scratch',
        cwd: `/scratch/${attemptId}`,
        uid: 1000,
        device: '42',
      },
      source: {
        bucket: 'private',
        key: `original/${videoId}`,
        etag: '"trusted-head"',
        bytes: '3',
        metadata: {
          'video-id': videoId,
          'session-id': sessionId,
          generation: '1',
          'declared-size': '3',
        },
      },
      reservations: [
        { id: randomUUID(), deviceGroup: 'scratch', fence: '1', bytes: '100' },
      ],
      limits: { input: '3', mp4: '20', jpeg: '5' },
      writers: [],
    };
  }

  it('should snapshot an exact versioned private document without sharing mutable references', () => {
    const input = fixture();
    const parsed = parseProcessingBinding(input);
    input.workspace.cwd = '/other';
    expect(parsed.workspace.cwd).not.toBe('/other');
    expect(Object.isFrozen(parsed.workspace)).toBe(true);
  });

  it.each(['url', 'secret', 'receipt', 'clientProof', 'signal'])(
    'should reject unrecognized %s instead of persisting arbitrary metadata',
    (field) => {
      expect(() =>
        parseProcessingBinding({ ...fixture(), [field]: 'forbidden' }),
      ).toThrow();
    },
  );

  it.each([0, 2, null])('should reject unsupported version %s', (version) => {
    expect(() => parseProcessingBinding({ ...fixture(), version })).toThrow();
  });

  it('should reject over-MAXJSON before accepting a document and reject extra roles/duplicate roles', () => {
    const input = fixture();
    input.source.etag = 'x'.repeat(MAX_PROCESSING_BINDING_BYTES + 1);
    expect(() => parseProcessingBinding(input)).toThrow();
    const valid = fixture();
    const writer = {
      role: 'source',
      path: `${valid.workspace.cwd}/input.media`,
      key: valid.source.key,
      contentType: null,
      metadata: valid.source.metadata,
      cap: '3',
      expectedBytes: '3',
      identity: null,
      uploadId: null,
      phase: 'uncertain',
      observation: null,
    };
    expect(() =>
      parseProcessingBinding({ ...valid, writers: [writer, writer] }),
    ).toThrow();
    expect(() =>
      parseProcessingBinding({
        ...valid,
        writers: [{ ...writer, role: 'arbitrary' }],
      }),
    ).toThrow();
  });

  it.each([
    '../escape',
    '/scratch/../escape',
    '/scratch/elsewhere',
    'https://secret',
  ])('should reject noncanonical/outside attempt workspace %s', (cwd) => {
    const input = fixture();
    input.workspace.cwd = cwd;
    expect(() => parseProcessingBinding(input)).toThrow();
  });

  it('should reject source identity mismatch, nonfinite allocations and unknown metadata', () => {
    const input = fixture();
    input.source.metadata.generation = '2';
    expect(() => parseProcessingBinding(input)).toThrow();
    const cap = fixture();
    cap.limits.mp4 = '9223372036854775808';
    expect(() => parseProcessingBinding(cap)).toThrow();
    const metadata = fixture();
    expect(() =>
      parseProcessingBinding({
        ...metadata,
        source: {
          ...metadata.source,
          metadata: { ...metadata.source.metadata, authorization: 'secret' },
        },
      }),
    ).toThrow();
  });

  it('should reject settled without explicit close and complete observations', () => {
    const input = fixture();
    expect(() =>
      parseProcessingBinding({
        ...input,
        writers: [
          {
            role: 'source',
            path: `${input.workspace.cwd}/input.media`,
            key: input.source.key,
            cap: '3',
            expectedBytes: '3',
            contentType: null,
            metadata: input.source.metadata,
            identity: null,
            uploadId: null,
            phase: 'settled',
            observation: {
              bytes: '3',
              localClosed: true,
              transportClosed: false,
              complete: true,
              remoteUncertain: false,
              abortAcknowledged: false,
            },
          },
        ],
      }),
    ).toThrow();
  });

  it('should reject oversized arrays and JSON values that are not plain data', () => {
    const input = fixture();
    expect(() =>
      parseProcessingBinding({
        ...input,
        reservations: Array(4).fill(input.reservations[0]),
      }),
    ).toThrow();
    expect(() =>
      parseProcessingBinding({ ...input, writers: Array(9).fill({}) }),
    ).toThrow();
    expect(() =>
      parseProcessingBinding({ ...input, source: new Date() }),
    ).toThrow();
    expect(() =>
      parseProcessingBinding({
        ...input,
        source: { ...input.source, bytes: 3n },
      }),
    ).toThrow();
  });

  it('should reject a remote writer whose MIME or exact identity metadata is not canonical', () => {
    const input = fixture();
    input.execution = { payload: input.payload, fence: '1', attempt: 1 };
    const key = `processed/${input.payload.videoId}/g1/f1/${input.attemptId}/${randomUUID()}/playback.mp4`;
    const writer = {
      role: 'remote-playback',
      path: `${input.workspace.cwd}/playback.mp4`,
      key,
      contentType: 'text/plain',
      metadata: { url: 'https://forbidden' },
      cap: '20',
      expectedBytes: '19',
      identity: { dev: '42', ino: '2', mtimeNs: '3', ctimeNs: '4' },
      uploadId: null,
      phase: 'uncertain',
      observation: null,
    };
    expect(() =>
      parseProcessingBinding({ ...input, writers: [writer] }),
    ).toThrow();
  });
});
