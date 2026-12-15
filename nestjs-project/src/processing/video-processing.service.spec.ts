import { Test, type TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { VideoProcessingService } from './video-processing.service';
import { ProcessingExecutionStoreService } from '../videos/processing-execution-store.service';
import { MEDIA_PROCESSOR, MediaProcessingFailure } from './processing-media';

describe('VideoProcessingService (offline authored)', () => {
  let module: TestingModule;
  let service: VideoProcessingService;
  const payload = {
    version: 1 as const,
    videoId: randomUUID(),
    outboxId: randomUUID(),
    generation: 1,
    originalKey: 'original/object',
  };
  const claim = { payload, attempt: 1, fence: '1' };
  const store = {
    preflight: jest.fn(),
    claim: jest.fn(),
    heartbeat: jest.fn(),
    assertAcknowledged: jest.fn(),
    fail: jest.fn(),
  };
  const permit = { close: jest.fn() };
  const media = { admit: jest.fn(), execute: jest.fn(), cancel: jest.fn() };
  beforeEach(async () => {
    jest.resetAllMocks();
    store.preflight.mockResolvedValue('runnable');
    media.admit.mockResolvedValue(permit);
    media.execute.mockResolvedValue(undefined);
    permit.close.mockResolvedValue(undefined);
    store.claim.mockResolvedValue(claim);
    store.assertAcknowledged.mockResolvedValue(undefined);
    store.fail.mockResolvedValue(undefined);
    module = await Test.createTestingModule({
      providers: [
        VideoProcessingService,
        { provide: ProcessingExecutionStoreService, useValue: store },
        { provide: MEDIA_PROCESSOR, useValue: media },
      ],
    }).compile();
    service = module.get(VideoProcessingService);
  });
  afterEach(async () => {
    await module.close();
  });
  it('should validate before admission and never spend a durable attempt on admission refusal', async () => {
    await expect(service.process({ ...payload, version: 2 })).rejects.toThrow(
      'Invalid processing job',
    );
    expect(media.admit).not.toHaveBeenCalled();
    media.admit.mockResolvedValueOnce(null);
    await expect(service.process(payload)).rejects.toThrow(
      'Processing admission unavailable',
    );
    expect(store.claim).not.toHaveBeenCalled();
  });
  it('should acquire admission before claiming, and ACK only after durable terminal state', async () => {
    await service.process(payload);
    expect(store.preflight.mock.invocationCallOrder[0]).toBeLessThan(
      media.admit.mock.invocationCallOrder[0],
    );
    expect(media.admit.mock.invocationCallOrder[0]).toBeLessThan(
      store.claim.mock.invocationCallOrder[0],
    );
    expect(store.assertAcknowledged).toHaveBeenCalledWith(claim);
    expect(permit.close).toHaveBeenCalledTimes(1);
  });
  it('should reject a structurally valid forged durable identity before allocating media', async () => {
    store.preflight.mockResolvedValueOnce('invalid');
    await expect(service.process(payload)).rejects.toThrow(
      'Invalid processing job',
    );
    expect(media.admit).not.toHaveBeenCalled();
    expect(store.claim).not.toHaveBeenCalled();
  });
  it.each(['terminal', 'exhausted'])(
    'should acknowledge durable %s reconciliation without admission or another claim',
    async (state) => {
      store.preflight.mockResolvedValueOnce(state);
      media.admit.mockResolvedValueOnce(null);
      await expect(service.process(payload)).resolves.toBeUndefined();
      expect(media.admit).not.toHaveBeenCalled();
      expect(store.claim).not.toHaveBeenCalled();
      expect(media.execute).not.toHaveBeenCalled();
    },
  );
  it.each(['stale', 'not-due'])(
    'should defer %s work before admission',
    async (state) => {
      store.preflight.mockResolvedValueOnce(state);
      await expect(service.process(payload)).rejects.toThrow(
        'Processing claim unavailable',
      );
      expect(media.admit).not.toHaveBeenCalled();
      expect(store.claim).not.toHaveBeenCalled();
    },
  );
  it('should not accept a noop media adapter as success', async () => {
    store.assertAcknowledged.mockRejectedValueOnce(
      new Error('Processing ownership lost'),
    );
    await expect(service.process(payload)).rejects.toThrow(
      'Processing execution failed',
    );
    expect(store.fail).not.toHaveBeenCalled();
  });
  it('should not ACK a busy, early or stale claim and should close only its own admission handle', async () => {
    store.claim.mockResolvedValueOnce(null);
    await expect(service.process(payload)).rejects.toThrow(
      'Processing claim unavailable',
    );
    expect(media.execute).not.toHaveBeenCalled();
    expect(permit.close).toHaveBeenCalledTimes(1);
  });
  it('should sanitize unknown errors without storing their message as a domain failure', async () => {
    media.execute.mockRejectedValueOnce(
      new Error('https://signed?secret=password'),
    );
    await expect(service.process(payload)).rejects.toThrow(
      'Processing execution failed',
    );
    expect(store.fail).not.toHaveBeenCalled();
    expect(permit.close).toHaveBeenCalledTimes(1);
  });
  it('should persist a classified transient failure then propagate a sanitized retryable outcome', async () => {
    media.execute.mockRejectedValueOnce(
      new MediaProcessingFailure('PROCESSING_TRANSIENT', false),
    );
    await expect(service.process(payload)).rejects.toMatchObject({
      message: 'Processing retry scheduled',
      permanent: false,
    });
    expect(store.fail).toHaveBeenCalledWith(
      claim,
      'PROCESSING_TRANSIENT',
      false,
    );
  });
  it('should propagate a classified permanent failure only after recording terminal state', async () => {
    media.execute.mockRejectedValueOnce(
      new MediaProcessingFailure('MEDIA_UNSUPPORTED', true),
    );
    await expect(service.process(payload)).rejects.toMatchObject({
      message: 'Processing permanently failed',
      permanent: true,
    });
    expect(store.fail).toHaveBeenCalledWith(claim, 'MEDIA_UNSUPPORTED', true);
  });
  it('should stop queue retries after the fifth durable transient execution fails', async () => {
    store.claim.mockResolvedValueOnce({ ...claim, attempt: 5 });
    media.execute.mockRejectedValueOnce(
      new MediaProcessingFailure('PROCESSING_TRANSIENT', false),
    );
    await expect(service.process(payload)).rejects.toMatchObject({
      permanent: true,
    });
  });
});
