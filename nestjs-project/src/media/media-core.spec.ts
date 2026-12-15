import {
  buildDecodeCommand,
  buildEncodeCommand,
  buildThumbnailCommand,
  buildAttemptDirectory,
} from './media-commands';
import {
  assertMediaQualification,
  MediaCore,
  type MediaFiles,
  type MediaRunner,
} from './media-core';
import { assertCurrentSourceTransferReceipt } from '../storage/worker-source-transfer';

jest.mock('../storage/worker-source-transfer', () => ({
  assertCurrentSourceTransferReceipt: jest.fn(),
}));

const evidence = {
  identity: Object.freeze({
    dev: 1n,
    ino: 2n,
    size: 100n,
    mtimeNs: 3n,
    ctimeNs: 4n,
  }),
  sha256: 'a'.repeat(64),
};
const source = Object.freeze({
  path: '/scratch/attempt/input.media',
  bytes: 100n,
  md5: '',
  ...evidence,
});
const allocation = { mp4Bytes: 1_000n, jpegBytes: 2_097_152n };
const input = {
  source,
  permit: { register: jest.fn() },
  outputAllocation: allocation,
  claim: {
    payload: {
      version: 1 as const,
      videoId: '11111111-1111-4111-8111-111111111111',
      outboxId: '22222222-2222-4222-8222-222222222222',
      generation: 1,
      originalKey: 'original/video',
    },
    fence: '1',
    attempt: 1,
  },
};
const hashing = () => ({
  identityHash: jest.fn(() => Promise.resolve(evidence)),
});

function probeDocument() {
  return {
    format: {
      format_name: 'mov,mp4,m4a,3gp,3g2,mj2',
      duration: '0.04',
      tags: { major_brand: 'isom' },
    },
    streams: [
      {
        index: 0,
        codec_type: 'video',
        codec_name: 'h264',
        width: 320,
        height: 180,
        pix_fmt: 'yuv420p',
        sample_aspect_ratio: '1:1',
        avg_frame_rate: '25/1',
        field_order: 'progressive',
        profile: 'High',
        level: 30,
        disposition: { attached_pic: 0 },
      },
    ],
  };
}

describe('MediaCore', () => {
  beforeEach(() =>
    jest.mocked(assertCurrentSourceTransferReceipt).mockResolvedValue({
      receipt: source,
      cwd: '/scratch/attempt',
      sessionId: 'session',
    }),
  );
  const signal = new AbortController().signal;
  const guard = { check: jest.fn(() => Promise.resolve(undefined)) };
  const pixels = new Set(['yuv420p']);

  it('should reject absent allocation before invoking the runner', async () => {
    const run = jest.fn();
    const files = { ...hashing() } as unknown as MediaFiles;
    await expect(
      new MediaCore({ run }, files, pixels).normalize(
        {
          ...input,
          outputAllocation: undefined as unknown as typeof allocation,
        },
        guard,
        signal,
      ),
    ).rejects.toThrow();
    expect(run).not.toHaveBeenCalled();
  });

  it.each(['mp4Bytes', 'jpegBytes'] as const)(
    'should reject post-close %s overrun even with a successful simulated child',
    async (role) => {
      const run = jest.fn((command: { kind: string }) =>
        Promise.resolve({
          stdout:
            command.kind === 'probe' ? JSON.stringify(probeDocument()) : '',
        }),
      );
      const files: MediaFiles = {
        ...hashing(),
        assertWorkspace: () => Promise.resolve(undefined),
        container: () => Promise.resolve(undefined),
        size: () => Promise.resolve(100n),
        faststart: () => Promise.resolve(true),
        jpegDimensions: () => Promise.resolve({ width: 320, height: 180 }),
      };
      await expect(
        new MediaCore({ run }, files, pixels).normalize(
          { ...input, outputAllocation: { ...allocation, [role]: 99n } },
          guard,
          signal,
        ),
      ).rejects.toThrow();
    },
  );

  it.each(['mp4Bytes', 'jpegBytes'] as const)(
    'should conservatively reject exact %s saturation even if decode could succeed',
    async (role) => {
      const run = jest.fn((command: { kind: string }) =>
        Promise.resolve({
          stdout:
            command.kind === 'probe' ? JSON.stringify(probeDocument()) : '',
        }),
      );
      const files: MediaFiles = {
        ...hashing(),
        assertWorkspace: () => Promise.resolve(undefined),
        container: () => Promise.resolve(undefined),
        size: () => Promise.resolve(100n),
        faststart: () => Promise.resolve(true),
        jpegDimensions: () => Promise.resolve({ width: 320, height: 180 }),
      };
      await expect(
        new MediaCore({ run }, files, pixels).normalize(
          { ...input, outputAllocation: { ...allocation, [role]: 100n } },
          guard,
          signal,
        ),
      ).rejects.toThrow();
    },
  );

  it('should pass signal, guard and shared absolute phase deadlines to every filesystem phase', async () => {
    const run = jest.fn((command: { kind: string }) =>
      Promise.resolve({
        stdout: command.kind === 'probe' ? JSON.stringify(probeDocument()) : '',
      }),
    );
    const files = {
      identityHash: jest
        .fn<
          ReturnType<MediaFiles['identityHash']>,
          Parameters<MediaFiles['identityHash']>
        >()
        .mockResolvedValue(evidence),
      assertWorkspace: jest
        .fn<
          ReturnType<MediaFiles['assertWorkspace']>,
          Parameters<MediaFiles['assertWorkspace']>
        >()
        .mockResolvedValue(undefined),
      container: jest
        .fn<
          ReturnType<MediaFiles['container']>,
          Parameters<MediaFiles['container']>
        >()
        .mockResolvedValue(undefined),
      size: jest
        .fn<ReturnType<MediaFiles['size']>, Parameters<MediaFiles['size']>>()
        .mockResolvedValue(100n),
      faststart: jest
        .fn<
          ReturnType<MediaFiles['faststart']>,
          Parameters<MediaFiles['faststart']>
        >()
        .mockResolvedValue(true),
      jpegDimensions: jest
        .fn<
          ReturnType<MediaFiles['jpegDimensions']>,
          Parameters<MediaFiles['jpegDimensions']>
        >()
        .mockResolvedValue({ width: 320, height: 180 }),
    } satisfies MediaFiles;
    await new MediaCore({ run }, files, pixels).normalize(input, guard, signal);
    const deadline: unknown = expect.any(Number);
    const inspection: unknown = expect.objectContaining({
      signal,
      guard,
      deadline,
    });
    expect(files.assertWorkspace).toHaveBeenCalledWith(
      '/scratch/attempt',
      inspection,
    );
    expect(files.container).toHaveBeenCalledWith(
      '/scratch/attempt',
      inspection,
    );
    expect(files.faststart).toHaveBeenCalledWith(
      '/scratch/attempt',
      inspection,
    );
    expect(files.size).toHaveBeenCalledWith(
      '/scratch/attempt/playback.mp4',
      inspection,
    );
    expect(files.size).toHaveBeenCalledWith(
      '/scratch/attempt/thumbnail.jpg',
      inspection,
    );
    expect(files.jpegDimensions).toHaveBeenCalledWith(
      '/scratch/attempt',
      'thumbnail.jpg',
      inspection,
    );
    expect(files.assertWorkspace.mock.calls[0]?.[1]).toBe(
      files.container.mock.calls[0]?.[1],
    );
    expect(files.faststart.mock.calls[0]?.[1]).toBe(
      files.size.mock.calls[0]?.[1],
    );
    expect(files.size.mock.calls[1]?.[1]).toBe(
      files.jpegDimensions.mock.calls[0]?.[2],
    );
  });

  it('should preserve encode budgets beyond the single timer boundary without adding a duration quota', () => {
    const command = buildEncodeCommand(
      '/scratch/attempt',
      0,
      null,
      0,
      108_000,
      allocation.mp4Bytes,
    );
    expect(command.timeoutMs).toBe(2_160_000_000);
    expect(
      buildDecodeCommand('/scratch/attempt', command.timeoutMs).timeoutMs,
    ).toBe(command.timeoutMs);
    expect(() =>
      buildEncodeCommand(
        '/scratch/attempt',
        0,
        null,
        0,
        Number.MAX_VALUE,
        allocation.mp4Bytes,
      ),
    ).toThrow('Invalid media deadline');
  });

  it('should stop after cancellation during thumbnail inspection without decoding or selecting a fallback', async () => {
    const controller = new AbortController();
    const run = jest.fn((command: { kind: string }) =>
      Promise.resolve({
        stdout: command.kind === 'probe' ? JSON.stringify(probeDocument()) : '',
      }),
    );
    const files: MediaFiles = {
      ...hashing(),
      assertWorkspace: () => Promise.resolve(undefined),
      container: () => Promise.resolve(undefined),
      size: () => Promise.resolve(100n),
      faststart: () => Promise.resolve(true),
      jpegDimensions: () => {
        controller.abort();
        return Promise.resolve({ width: 320, height: 180 });
      },
    };
    await expect(
      new MediaCore({ run }, files, pixels).normalize(
        input,
        guard,
        controller.signal,
      ),
    ).rejects.toMatchObject({ code: 'ABORT' });
    expect(
      run.mock.calls.filter(([command]) => command.kind === 'thumbnail'),
    ).toHaveLength(1);
    expect(
      run.mock.calls.some(([command]) => command.kind === 'decode-jpeg'),
    ).toBe(false);
  });

  it('should use distinct immutable fenced attempt directories and reject traversal', () => {
    const id = 'a4d82143-c29a-4602-b477-2a9949334549';
    expect(buildAttemptDirectory('/scratch', id, 1, '12', id)).not.toBe(
      buildAttemptDirectory('/scratch', id, 1, '13', id),
    );
    expect(() =>
      buildAttemptDirectory('/scratch', '../original', 1, '12', id),
    ).toThrow();
    expect(() => buildAttemptDirectory('/scratch', id, 1, '0', id)).toThrow();
  });
  it('should always encode, never remux, cap threads and prohibit network protocols', () => {
    const args = buildEncodeCommand(
      '/scratch/attempt',
      0,
      null,
      0,
      60,
      allocation.mp4Bytes,
    ).args;
    expect(args).toEqual(
      expect.arrayContaining([
        'file',
        'libx264',
        'veryfast',
        '23',
        'yuv420p',
        '+faststart',
        '-an',
        '-noautorotate',
        '-n',
      ]),
    );
    expect(args).not.toContain('copy');
    expect(args).not.toContain('-fs');
    expect(args).not.toContain('-t');
    expect(args).not.toContain('-maxrate');
  });
  it('should seek within a short clip and use a separate exclusive fallback output', () => {
    const first = buildThumbnailCommand(
      '/scratch/attempt',
      0.04,
      false,
      30_000,
      allocation.jpegBytes,
    );
    const fallback = buildThumbnailCommand(
      '/scratch/attempt',
      0.04,
      true,
      29_000,
      allocation.jpegBytes,
    );
    expect(first.args).toEqual(
      expect.arrayContaining(['-ss', '0.02', 'thumbnail.jpg']),
    );
    expect(fallback.args).not.toContain('-ss');
    expect(fallback.args).toContain('thumbnail-fallback.jpg');
  });
  it('should fail decoding empty streams and decode exactly the named JPEG without a pattern', () => {
    for (const jpeg of [undefined, 'thumbnail.jpg', 'thumbnail-fallback.jpg']) {
      const args = buildDecodeCommand('/scratch/attempt', 30_000, jpeg).args;
      expect(args).toEqual(
        expect.arrayContaining(['-abort_on', 'empty_output_stream']),
      );
      expect(args).not.toContain('copy');
      expect(args).not.toContain('-frames:v');
      if (jpeg) {
        expect(args.slice(0, args.indexOf('-i'))).toEqual(
          expect.arrayContaining(['-pattern_type', 'none']),
        );
      }
    }
  });
  it.each(['video', 'audio', 'subtitle', 'data', 'attachment'])(
    'should reject an unexpected playback %s stream before thumbnails',
    async (codecType) => {
      const output = probeDocument();
      const streams: Record<string, unknown>[] = output.streams;
      streams.push(
        codecType === 'video'
          ? { ...output.streams[0], index: 1 }
          : {
              index: 1,
              codec_type: codecType,
              codec_name: codecType === 'audio' ? 'aac' : 'unknown',
              channels: 2,
              sample_rate: '48000',
              profile: 'LC',
            },
      );
      let probes = 0;
      const run = jest.fn((command: { kind: string }) =>
        Promise.resolve({
          stdout:
            command.kind === 'probe'
              ? JSON.stringify(++probes === 1 ? probeDocument() : output)
              : '',
        }),
      );
      const files: MediaFiles = {
        ...hashing(),
        assertWorkspace: () => Promise.resolve(undefined),
        container: () => Promise.resolve(undefined),
        size: () => Promise.resolve(100n),
        faststart: () => Promise.resolve(true),
        jpegDimensions: () => Promise.resolve({ width: 320, height: 180 }),
      };
      await expect(
        new MediaCore({ run }, files, pixels).normalize(input, guard, signal),
      ).rejects.toThrow('Invalid normalized playback');
      expect(
        run.mock.calls.some(([command]) => command.kind === 'thumbnail'),
      ).toBe(false);
    },
  );
  it('should full-decode playback and JPEG before returning local validated artifacts', async () => {
    const doc = JSON.stringify(probeDocument());
    const run = jest.fn((command: { kind: string }) =>
      Promise.resolve({
        stdout: command.kind === 'probe' ? doc : '',
      }),
    );
    const files: MediaFiles = {
      ...hashing(),
      assertWorkspace: jest.fn(() => Promise.resolve(undefined)),
      container: jest.fn(() => Promise.resolve(undefined)),
      size: jest.fn(() => Promise.resolve(100n)),
      faststart: jest.fn(() => Promise.resolve(true)),
      jpegDimensions: jest.fn(() =>
        Promise.resolve({ width: 320, height: 180 }),
      ),
    };
    const core = new MediaCore({ run } as MediaRunner, files, pixels);
    const result = await core.normalize(input, guard, signal);
    expect(run.mock.calls.map(([command]) => command.kind)).toEqual([
      'probe',
      'encode',
      'decode',
      'probe',
      'thumbnail',
      'decode-jpeg',
    ]);
    expect(result.metadata.playback).toMatchObject({
      videoCodec: 'h264',
      pixelFormat: 'yuv420p',
    });
    expect(result).not.toHaveProperty('ready');
    expect(assertMediaQualification(result)).toBe(result);
    expect(result.thumbnailSize).toBe(100n);
    expect(Object.isFrozen(result)).toBe(true);
    expect(Object.isFrozen(result.metadata.playback?.frameRate)).toBe(true);
    for (const forged of [
      true,
      {},
      { ...result },
      Object.create(result) as unknown,
      new Proxy(result, {}),
      { ...result, metadata: { ...result.metadata, playback: null } },
    ]) {
      expect(() => assertMediaQualification(forged)).toThrow(
        'Unqualified media result',
      );
    }
  });
  it.each(['audio', 'cover'])(
    'should reject an extra %s even with preserved valid AAC audio',
    async (extra) => {
      const original = probeDocument();
      const originalStreams: Record<string, unknown>[] = original.streams;
      const audio = {
        index: 1,
        codec_type: 'audio',
        codec_name: 'aac',
        channels: 2,
        sample_rate: '48000',
        profile: 'LC',
      };
      originalStreams.push(audio);
      const output = {
        ...original,
        streams: [
          ...originalStreams,
          extra === 'audio'
            ? { ...audio, index: 2 }
            : {
                ...original.streams[0],
                index: 2,
                disposition: { attached_pic: 1 },
              },
        ],
      };
      let probes = 0;
      const run = jest.fn((command: { kind: string }) =>
        Promise.resolve({
          stdout:
            command.kind === 'probe'
              ? JSON.stringify(++probes === 1 ? original : output)
              : '',
        }),
      );
      const files: MediaFiles = {
        ...hashing(),
        assertWorkspace: () => Promise.resolve(undefined),
        container: () => Promise.resolve(undefined),
        size: () => Promise.resolve(100n),
        faststart: () => Promise.resolve(true),
        jpegDimensions: () => Promise.resolve({ width: 320, height: 180 }),
      };
      await expect(
        new MediaCore({ run }, files, pixels).normalize(input, guard, signal),
      ).rejects.toThrow('Invalid normalized playback');
      expect(
        run.mock.calls.some(([command]) => command.kind === 'thumbnail'),
      ).toBe(false);
    },
  );
  it('should not accept empty/oversize JPEG or treat a resource failure as a seek fallback', async () => {
    const run = jest.fn((command: { kind: string }) =>
      Promise.resolve({
        stdout: command.kind === 'probe' ? JSON.stringify(probeDocument()) : '',
      }),
    );
    const files: MediaFiles = {
      ...hashing(),
      assertWorkspace: () => Promise.resolve(undefined),
      container: () => Promise.resolve(undefined),
      size: (name) =>
        Promise.resolve(name.endsWith('.jpg') ? 2_097_153n : 100n),
      faststart: () => Promise.resolve(true),
      jpegDimensions: () => Promise.resolve({ width: 320, height: 180 }),
    };
    await expect(
      new MediaCore({ run } as MediaRunner, files, pixels).normalize(
        input,
        guard,
        signal,
      ),
    ).rejects.toThrow();
    expect(
      run.mock.calls.filter(([command]) => command.kind === 'thumbnail'),
    ).toHaveLength(1);
  });
  it('should use the first-frame fallback only when seek yields no file', async () => {
    const run = jest.fn((command: { kind: string }) =>
      Promise.resolve({
        stdout: command.kind === 'probe' ? JSON.stringify(probeDocument()) : '',
      }),
    );
    const files: MediaFiles = {
      ...hashing(),
      assertWorkspace: () => Promise.resolve(undefined),
      container: () => Promise.resolve(undefined),
      size: (name) => {
        if (name.endsWith('/thumbnail.jpg'))
          return Promise.reject(
            Object.assign(new Error('missing'), { code: 'ENOENT' }),
          );
        return Promise.resolve(100n);
      },
      faststart: () => Promise.resolve(true),
      jpegDimensions: () => Promise.resolve({ width: 320, height: 180 }),
    };
    const result = await new MediaCore(
      { run } as MediaRunner,
      files,
      pixels,
    ).normalize(input, guard, signal);
    expect(result.thumbnailPath).toBe(
      '/scratch/attempt/thumbnail-fallback.jpg',
    );
    expect(
      run.mock.calls.filter(([command]) => command.kind === 'thumbnail'),
    ).toHaveLength(2);
  });
  it('should reject a failed full decode before generating a thumbnail', async () => {
    const run = jest.fn((command: { kind: string }) => {
      if (command.kind === 'decode')
        return Promise.reject(new Error('decode failed'));
      return Promise.resolve({
        stdout: command.kind === 'probe' ? JSON.stringify(probeDocument()) : '',
      });
    });
    const files: MediaFiles = {
      ...hashing(),
      assertWorkspace: () => Promise.resolve(undefined),
      container: () => Promise.resolve(undefined),
      size: () => Promise.resolve(100n),
      faststart: () => Promise.resolve(true),
      jpegDimensions: () => Promise.resolve({ width: 320, height: 180 }),
    };
    await expect(
      new MediaCore({ run } as MediaRunner, files, pixels).normalize(
        input,
        guard,
        signal,
      ),
    ).rejects.toThrow('decode failed');
    expect(
      run.mock.calls.some(([command]) => command.kind === 'thumbnail'),
    ).toBe(false);
  });
  it('should not qualify a successfully exited truncated-duration playback', async () => {
    const output = probeDocument();
    output.format.duration = '1';
    let probes = 0;
    const run = jest.fn((command: { kind: string }) =>
      Promise.resolve({
        stdout:
          command.kind === 'probe'
            ? JSON.stringify(++probes === 1 ? probeDocument() : output)
            : '',
      }),
    );
    const files: MediaFiles = {
      ...hashing(),
      assertWorkspace: () => Promise.resolve(undefined),
      container: () => Promise.resolve(undefined),
      size: () => Promise.resolve(100n),
      faststart: () => Promise.resolve(true),
      jpegDimensions: () => Promise.resolve({ width: 320, height: 180 }),
    };
    await expect(
      new MediaCore({ run }, files, pixels).normalize(input, guard, signal),
    ).rejects.toThrow('Invalid normalized playback');
    expect(
      run.mock.calls.some(([command]) => command.kind === 'thumbnail'),
    ).toBe(false);
  });
  it('should reject known SDR colors lost during normalization', async () => {
    const original = probeDocument();
    Object.assign(original.streams[0], {
      color_space: 'bt709',
      color_transfer: 'bt709',
      color_primaries: 'bt709',
    });
    let probes = 0;
    const run = jest.fn((command: { kind: string }) =>
      Promise.resolve({
        stdout:
          command.kind === 'probe'
            ? JSON.stringify(++probes === 1 ? original : probeDocument())
            : '',
      }),
    );
    const files: MediaFiles = {
      ...hashing(),
      assertWorkspace: () => Promise.resolve(undefined),
      container: () => Promise.resolve(undefined),
      size: () => Promise.resolve(100n),
      faststart: () => Promise.resolve(true),
      jpegDimensions: () => Promise.resolve({ width: 320, height: 180 }),
    };
    await expect(
      new MediaCore({ run } as MediaRunner, files, pixels).normalize(
        input,
        guard,
        signal,
      ),
    ).rejects.toThrow('Invalid normalized color evidence');
  });
});
