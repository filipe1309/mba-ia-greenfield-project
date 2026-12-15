import { Test } from '@nestjs/testing';
import { LeanMediaProcessor } from './lean-media-processor';
import { LeanMediaIo } from './lean-media-io';
import { LeanMediaTools } from './lean-media-tools';
import { LeanProcessingFinalizerService } from '../videos/lean-processing-finalizer.service';
import { MediaProcessingFailure } from './processing-media';
import { validMediaMetadata } from '../test/video-persistence';

// Authored before implementation. Offline source only: not executed.
describe('LeanMediaProcessor', () => {
  const payload = {
    version: 1 as const,
    videoId: '00000000-0000-4000-8000-000000000001',
    outboxId: '00000000-0000-4000-8000-000000000002',
    generation: 1,
    originalKey: 'original/video',
  };
  const claim = { payload, fence: '1', attempt: 1 };
  const metadata = {
    original: validMediaMetadata(),
    playback: validMediaMetadata(),
  };

  async function setup() {
    const io = {
      prepareStorage: jest.fn().mockResolvedValue(undefined),
      admit: jest.fn().mockResolvedValue({
        cwd: '/scratch/attempt',
        inputBytes: 3,
        outputBytes: 10000000n,
        etag: 'etag',
        sessionId: 'session',
      }),
      check: jest.fn().mockResolvedValue(undefined),
      download: jest.fn().mockResolvedValue('a'.repeat(64)),
      upload: jest
        .fn()
        .mockResolvedValueOnce({ size: 19 })
        .mockResolvedValueOnce({ size: 7 }),
      remove: jest.fn().mockResolvedValue(undefined),
    };
    const tools = {
      process: jest
        .fn<
          ReturnType<LeanMediaTools['process']>,
          Parameters<LeanMediaTools['process']>
        >()
        .mockResolvedValue({ metadata, playbackBytes: 19, thumbnailBytes: 7 }),
    };
    const finalizer = { finalize: jest.fn().mockResolvedValue(undefined) };
    const module = await Test.createTestingModule({
      providers: [
        LeanMediaProcessor,
        { provide: LeanMediaIo, useValue: io },
        { provide: LeanMediaTools, useValue: tools },
        { provide: LeanProcessingFinalizerService, useValue: finalizer },
      ],
    }).compile();
    return {
      module,
      service: module.get(LeanMediaProcessor),
      io,
      tools,
      finalizer,
    };
  }

  it('should download before media work, upload both artifacts and finalize the same execution', async () => {
    const h = await setup();
    try {
      const permit = await h.service.admit(payload);
      await h.service.execute(claim, permit!, new AbortController().signal);
      expect(h.io.download.mock.invocationCallOrder[0]).toBeLessThan(
        h.tools.process.mock.invocationCallOrder[0],
      );
      expect(h.io.upload).toHaveBeenCalledTimes(2);
      const playbackKey: unknown = expect.stringContaining('/f1/a1/');
      const thumbnailKey: unknown = expect.stringContaining('/f1/a1/');
      expect(h.finalizer.finalize).toHaveBeenCalledWith(
        expect.objectContaining({
          claim,
          originalBytes: 3,
          sha256: 'a'.repeat(64),
          metadata,
          playbackKey,
          thumbnailKey,
        }),
      );
      await permit!.close();
      expect(h.io.remove).toHaveBeenCalledTimes(1);
    } finally {
      await h.module.close();
    }
  });

  it('should prepare private storage before the worker starts consuming', async () => {
    const h = await setup();
    try {
      await h.module.init();
      expect(h.io.prepareStorage).toHaveBeenCalledTimes(1);
      expect(h.io.download).not.toHaveBeenCalled();
    } finally {
      await h.module.close();
    }
  });

  it('should propagate finalization uncertainty without classifying it as a media failure', async () => {
    const h = await setup();
    try {
      const error = new Error('commit acknowledgment uncertain');
      h.finalizer.finalize.mockRejectedValueOnce(error);
      const permit = await h.service.admit(payload);
      await expect(
        h.service.execute(claim, permit!, new AbortController().signal),
      ).rejects.toBe(error);
      await permit!.close();
    } finally {
      await h.module.close();
    }
  });

  it('should never finalize partial uploads and should expose a retryable failure', async () => {
    const h = await setup();
    try {
      h.io.upload
        .mockReset()
        .mockRejectedValue(new Error('storage unavailable'));
      const permit = await h.service.admit(payload);
      await expect(
        h.service.execute(claim, permit!, new AbortController().signal),
      ).rejects.toBeInstanceOf(MediaProcessingFailure);
      expect(h.finalizer.finalize).not.toHaveBeenCalled();
      await permit!.close();
    } finally {
      await h.module.close();
    }
  });

  it('should reject reuse, foreign execution and simultaneous admission', async () => {
    const h = await setup();
    try {
      const permit = await h.service.admit(payload);
      await expect(h.service.admit(payload)).resolves.toBeNull();
      await expect(
        h.service.execute(
          { ...claim, payload: { ...payload, generation: 2 } },
          permit!,
          new AbortController().signal,
        ),
      ).rejects.toThrow();
      expect(h.io.download).not.toHaveBeenCalled();
      await permit!.close();
    } finally {
      await h.module.close();
    }
  });

  it('should abort and join active media before removing the unique workspace', async () => {
    const h = await setup();
    try {
      let started!: () => void;
      const running = new Promise<void>((resolve) => {
        started = resolve;
      });
      h.tools.process.mockImplementation(
        async (_workspace, signal: AbortSignal) => {
          started();
          await new Promise<void>((resolve) => {
            signal.addEventListener('abort', () => resolve(), { once: true });
          });
          throw new Error('aborted after child close');
        },
      );
      const permit = await h.service.admit(payload);
      const outcome = h.service.execute(
        claim,
        permit!,
        new AbortController().signal,
      );
      const rejected = expect(outcome).rejects.toBeInstanceOf(
        MediaProcessingFailure,
      );
      await running;
      await h.service.cancel();
      await rejected;
      expect(h.io.remove).toHaveBeenCalledTimes(1);
      expect(h.finalizer.finalize).not.toHaveBeenCalled();
    } finally {
      await h.module.close();
    }
  });
});
