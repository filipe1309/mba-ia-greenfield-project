import { randomUUID } from 'node:crypto';
import {
  parseProcessingJob,
  processingJobId,
  processingJobOptions,
  isProcessingTransportFailure,
} from './processing-job';

describe('processing job contract (offline authored)', () => {
  const payload = {
    version: 1,
    outboxId: randomUUID(),
    videoId: randomUUID(),
    generation: 1,
    originalKey: 'original/object',
  };
  it('should snapshot an exact versioned payload and use a colon-free stable logical ID', () => {
    expect(parseProcessingJob(payload)).toEqual(payload);
    expect(parseProcessingJob(payload)).not.toBe(payload);
    expect(processingJobId(parseProcessingJob(payload))).toBe(
      `video-${payload.videoId}-g1`,
    );
  });
  it.each([
    null,
    [],
    {},
    { ...payload, version: 2 },
    { ...payload, generation: 1.5 },
    { ...payload, generation: 0 },
    { ...payload, outboxId: 'invalid' },
    { ...payload, originalKey: 'https://secret.example/key?token=secret' },
    { ...payload, originalKey: '../escape' },
    { ...payload, credential: 'secret' },
  ])(
    'should reject malformed or credential-bearing transport without echoing input',
    (value) => {
      expect(() => parseProcessingJob(value)).toThrow('Invalid processing job');
      try {
        parseProcessingJob(value);
      } catch (error) {
        expect(String(error)).not.toContain('secret');
      }
    },
  );
  it('should configure bounded queue retries independently of the durable DB budget', () => {
    expect(processingJobOptions(parseProcessingJob(payload))).toMatchObject({
      attempts: 5,
      backoff: { type: 'exponential', delay: 5000, jitter: 0.5 },
      removeOnComplete: { age: 86400, count: 1000 },
      removeOnFail: { age: 604800, count: 10000 },
    });
  });
  it('should distinguish known broker availability failures from fatal implementation errors', () => {
    expect(
      isProcessingTransportFailure(
        Object.assign(new Error('connect failed'), { code: 'ECONNREFUSED' }),
      ),
    ).toBe(true);
    expect(isProcessingTransportFailure(new Error('Command timed out'))).toBe(
      true,
    );
    expect(
      isProcessingTransportFailure(new TypeError('unexpected API shape')),
    ).toBe(false);
  });
});
