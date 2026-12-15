import { Test } from '@nestjs/testing';
import {
  WorkerMediaProcessor,
  type WorkerMediaDependencies,
} from './worker-media-processor';
import {
  ProcessingEnvelopeDecisionRequired,
  Td12ProcessingEnvelope,
} from './processing-output-envelope';
import { WorkerMediaModule } from './worker-media.module';
import { parseProcessingBinding } from '../videos/processing-binding';
import type { ProcessingRegistryHandle } from '../videos/processing-writer-registry.service';
import type { QualifiedMediaResult } from '../media/media-core';
import type { SourceTransferReceipt } from '../storage/worker-source-transfer';
import type { ArtifactUploadReceipt } from '../storage/worker-artifact-upload';

// SOURCE OFFLINE: authored before implementation; NOT RUN. Fakes at owned
// service/OS boundaries test orchestration, NOT issuance, media or SQL validity.
describe('WorkerMediaProcessor', () => {
  const payload = {
    version: 1 as const,
    videoId: '11111111-1111-4111-8111-111111111111',
    outboxId: '22222222-2222-4222-8222-222222222222',
    generation: 1,
    originalKey: 'original/video',
  };
  const attemptId = '33333333-3333-4333-8333-333333333333';
  const sessionId = '44444444-4444-4444-8444-444444444444';
  const claim = { payload, fence: '2', attempt: 1 };
  const target = {
    name: 'scratch',
    path: '/scratch',
    deviceGroup: 'disk',
    expectedDevice: '42',
    expectedUid: 1000,
    budget: 'host' as const,
    initialAvailableBytes: 100000000000n,
    otherGrowthBytes: 1n,
  };
  const metadata = {
    'video-id': payload.videoId,
    'session-id': sessionId,
    generation: '1',
    'declared-size': '3',
  };

  async function fixture() {
    const events: string[] = [];
    const binding = parseProcessingBinding({
      version: 1,
      attemptId,
      payload,
      execution: null,
      workspace: {
        root: '/scratch',
        cwd: `/scratch/${attemptId}`,
        uid: 1000,
        device: '42',
      },
      source: {
        bucket: 'private',
        key: payload.originalKey,
        etag: 'opaque',
        bytes: '3',
        metadata,
      },
      limits: { input: '3', mp4: '1000', jpeg: '2097152' },
      writers: [],
      reservations: [
        {
          id: '55555555-5555-4555-8555-555555555555',
          deviceGroup: 'disk',
          fence: '1',
          bytes: '10000000',
        },
      ],
    });
    const handle: ProcessingRegistryHandle = {
      anchorId: binding.reservations[0].id,
      binding,
    };
    const source = {
      path: `${binding.workspace.cwd}/input.media`,
      bytes: 3n,
    } as SourceTransferReceipt;
    const identity = { dev: 42n, ino: 1n, size: 10n, mtimeNs: 1n, ctimeNs: 1n };
    const media = {
      playbackPath: `${binding.workspace.cwd}/playback.mp4`,
      thumbnailPath: `${binding.workspace.cwd}/thumbnail.jpg`,
      playbackSize: 10n,
      thumbnailSize: 10n,
      playback: { identity, sha256: 'a'.repeat(64) },
      thumbnail: { identity, sha256: 'b'.repeat(64) },
    } as QualifiedMediaResult;
    const deps: WorkerMediaDependencies = {
      registry: {
        stage: jest.fn(() => {
          events.push('stage');
          return Promise.resolve(handle);
        }),
        bindExecution: jest.fn((value, execution) => {
          events.push('bind');
          return Promise.resolve({
            ...value,
            binding: { ...value.binding, execution },
          });
        }),
        check: jest.fn(() => Promise.resolve(undefined)),
        heartbeat: jest.fn((value) => Promise.resolve(value)),
        register: jest.fn((value) => Promise.resolve(value)),
        record: jest.fn((value) => Promise.resolve(value)),
        bindUpload: jest.fn((value) => Promise.resolve(value)),
      },
      head: {
        headObject: jest.fn(() => {
          events.push('head');
          return Promise.resolve({
            key: payload.originalKey,
            size: 3,
            etag: 'opaque',
            metadata,
          });
        }),
      },
      envelope: { estimate: jest.fn(() => 1000n) },
      workspace: {
        create: jest.fn(() => {
          events.push('workspace');
          return Promise.resolve();
        }),
      },
      source: {
        download: jest.fn(() => {
          events.push('download');
          return Promise.resolve(source);
        }),
      },
      core: {
        create: () => ({
          normalize: jest.fn(() => {
            events.push('normalize');
            return Promise.resolve(media);
          }),
        }),
      },
      upload: {
        upload: jest.fn((request) => {
          events.push(request.artifact);
          return Promise.resolve({} as ArtifactUploadReceipt);
        }),
      },
      transport: { observe: jest.fn(() => Promise.resolve(undefined)) },
      finalizer: {
        finalize: jest.fn(() => {
          events.push('finalize');
          return Promise.resolve('committed' as const);
        }),
      },
      guard: { check: jest.fn(() => Promise.resolve(undefined)) },
      options: {
        bucket: 'private',
        scratch: target,
        storage: { ...target, name: 'storage', path: '/data' },
        allocation: {
          fixture: { blockBytes: 4096n, metadataBytes: 4096n },
          scratch: { blockBytes: 4096n, metadataBytes: 4096n },
          storage: { blockBytes: 4096n, metadataBytes: 4096n },
          multipartPartBytes: 67108864n,
        },
      },
    };
    const module = await Test.createTestingModule({
      providers: [
        {
          provide: WorkerMediaProcessor,
          useFactory: () => new WorkerMediaProcessor(deps),
        },
      ],
    }).compile();
    return {
      processor: module.get(WorkerMediaProcessor),
      module,
      events,
      deps,
      source,
      media,
    };
  }

  it('should stage before claim-facing return, then bind before workspace/download and finalize only after both uploads', async () => {
    const f = await fixture();
    try {
      const permit = await f.processor.admit(payload);
      expect(f.events).toEqual(['head', 'stage']);
      await f.processor.execute(claim, permit!, new AbortController().signal);
      expect(f.events).toEqual([
        'head',
        'stage',
        'bind',
        'workspace',
        'download',
        'normalize',
        'playback',
        'thumbnail',
        'finalize',
      ]);
      const final = jest.mocked(f.deps.finalizer.finalize).mock.calls[0][0];
      expect(final.source).toBe(f.source);
      expect(final.media).toBe(f.media);
      expect(jest.mocked(f.deps.source.download).mock.calls[0][1]).toBe(
        final.sourcePermit,
      );
      expect(
        jest
          .mocked(f.deps.upload.upload)
          .mock.calls.every((call) => call[1] === final.artifactPermit),
      ).toBe(true);
      await permit!.close();
    } finally {
      await f.module.close();
    }
  });

  it('should reject copied/foreign permits and changed payloads before binding or local I/O', async () => {
    const f = await fixture();
    try {
      const permit = await f.processor.admit(payload);
      await expect(
        f.processor.execute(
          claim,
          { ...permit! },
          new AbortController().signal,
        ),
      ).rejects.toThrow();
      await expect(
        f.processor.execute(
          { ...claim, payload: { ...payload, generation: 2 } },
          permit!,
          new AbortController().signal,
        ),
      ).rejects.toThrow();
      expect(f.events).toEqual(['head', 'stage']);
      await permit!.close();
    } finally {
      await f.module.close();
    }
  });

  it('should not download when execution binding fails or finalize after normalization fails', async () => {
    const f = await fixture();
    try {
      jest
        .mocked(f.deps.registry.bindExecution)
        .mockRejectedValueOnce(new Error('stale fence'));
      const permit = await f.processor.admit(payload);
      if (!permit) throw new Error('Expected owned media admission');
      await expect(
        f.processor.execute(claim, permit, new AbortController().signal),
      ).rejects.toThrow();
      expect(f.deps.source.download).not.toHaveBeenCalled();
      expect(f.deps.finalizer.finalize).not.toHaveBeenCalled();
      expect(f.deps.registry.register).not.toHaveBeenCalled();
      await expect(permit.close()).rejects.toThrow(
        'Worker media ownership remains uncertain; full allocation retained',
      );
    } finally {
      await f.module.close();
    }
  });

  it('should abort and join blocked source work on cancel/permit.close, never upload/finalize early', async () => {
    const f = await fixture();
    let finish!: () => void;
    let started!: () => void;
    const acquired = new Promise<void>((resolve) => {
      started = resolve;
    });
    const blocked = new Promise<void>((resolve) => {
      finish = resolve;
    });
    let signal: AbortSignal | undefined;
    jest
      .mocked(f.deps.source.download)
      .mockImplementationOnce(async (request) => {
        signal = request.signal;
        started();
        await blocked;
        throw new Error('closed after abort');
      });
    try {
      const permit = await f.processor.admit(payload);
      const execution = expect(
        f.processor.execute(claim, permit!, new AbortController().signal),
      ).rejects.toThrow();
      await acquired;
      let joined = false;
      const cancellation = f.processor.cancel().then(() => {
        joined = true;
      });
      const closing = permit!.close();
      await Promise.resolve();
      expect(signal?.aborted).toBe(true);
      expect(joined).toBe(false);
      expect(f.deps.finalizer.finalize).not.toHaveBeenCalled();
      finish();
      await Promise.all([execution, cancellation, closing]);
      expect(f.deps.upload.upload).not.toHaveBeenCalled();
      await expect(f.processor.admit(payload)).rejects.toThrow();
    } finally {
      await f.module.close();
    }
  });

  it('should retain a failed cap attempt without uploads or a false ready', async () => {
    const f = await fixture();
    try {
      f.deps.core.create = () => ({
        normalize: jest.fn(() => {
          return Promise.reject(new Error('cap hit; child already closed'));
        }),
      });
      const permit = await f.processor.admit(payload);
      await expect(
        f.processor.execute(claim, permit!, new AbortController().signal),
      ).rejects.toThrow();
      expect(f.deps.upload.upload).not.toHaveBeenCalled();
      expect(f.deps.finalizer.finalize).not.toHaveBeenCalled();
      await permit!.close();
    } finally {
      await f.module.close();
    }
  });

  it('should expose the precise encode-envelope decision instead of pretending the remux heuristic bounds encode', () => {
    expect(() => new Td12ProcessingEnvelope().estimate(1000n)).toThrow(
      ProcessingEnvelopeDecisionRequired,
    );
  });

  it('should reject default and unqualified composition before any resource acquisition', () => {
    expect(() => WorkerMediaModule.register()).toThrow('not qualified');
  });
});
