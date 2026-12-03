import { envValidationSchema } from './env.validation';
import type { ValidationResult } from 'joi';

const requiredEnv = {
  DB_USERNAME: 'user',
  DB_PASSWORD: 'pass',
  DB_NAME: 'db',
  JWT_SECRET: 'secret',
  JWT_REFRESH_SECRET: 'refresh-secret',
  STORAGE_INTERNAL_ENDPOINT: 'http://minio:9000',
  STORAGE_PUBLIC_ENDPOINT: 'http://localhost:9000',
  STORAGE_REGION: 'us-east-1',
  STORAGE_BUCKET: 'streamtube-test',
  STORAGE_ACCESS_KEY: 'phase03-test-access',
  STORAGE_SECRET_KEY: 'phase03-test-secret',
  STORAGE_CORS_ORIGINS: 'http://localhost:3000',
  QUEUE_REDIS_HOST: 'redis',
};

const validate = (env: Record<string, string>) =>
  envValidationSchema.validate(
    { ...requiredEnv, ...env },
    { allowUnknown: true, abortEarly: false },
  ) as ValidationResult<Record<string, string>>;

describe('envValidationSchema — SWAGGER_ENABLED', () => {
  it('should reject SWAGGER_ENABLED with an invalid value', () => {
    const { error } = validate({ SWAGGER_ENABLED: 'invalid' });
    expect(error).toBeDefined();
    expect(error!.message).toContain('SWAGGER_ENABLED');
  });

  it('should accept SWAGGER_ENABLED=true', () => {
    const { error } = validate({ SWAGGER_ENABLED: 'true' });
    expect(error).toBeUndefined();
  });

  it('should accept SWAGGER_ENABLED=false', () => {
    const { error } = validate({ SWAGGER_ENABLED: 'false' });
    expect(error).toBeUndefined();
  });

  it('should apply default false when SWAGGER_ENABLED is not set', () => {
    const result = validate({});
    expect(result.error).toBeUndefined();
    // Joi's failure branch intentionally exposes an untyped value.
    if (result.error) throw result.error;
    expect(result.value.SWAGGER_ENABLED).toBe('false');
  });
});

describe('envValidationSchema — Phase 03', () => {
  it.each([
    'STORAGE_INTERNAL_ENDPOINT',
    'STORAGE_PUBLIC_ENDPOINT',
    'STORAGE_REGION',
    'STORAGE_BUCKET',
    'STORAGE_ACCESS_KEY',
    'STORAGE_SECRET_KEY',
    'STORAGE_CORS_ORIGINS',
    'QUEUE_REDIS_HOST',
  ])('should reject missing required configuration %s', (key) => {
    const input: Record<string, string> = { ...requiredEnv };
    delete input[key];
    const result = envValidationSchema.validate(input, {
      allowUnknown: true,
      abortEarly: false,
    });
    expect(result.error?.message).toContain(key);
  });

  it.each([
    ['STORAGE_INTERNAL_ENDPOINT', 'not-a-url'],
    ['STORAGE_PUBLIC_ENDPOINT', 'ftp://minio:9000'],
    ['STORAGE_BUCKET', 'Invalid_Bucket'],
    ['QUEUE_REDIS_PORT', '0'],
    ['VIDEO_PART_SIZE_BYTES', '1024'],
    ['VIDEO_MAX_UPLOAD_BYTES', '10737418240'],
  ])('should reject invalid configuration %s', (key, value) => {
    expect(validate({ [key]: value }).error?.message).toContain(key);
  });

  it('should validate and coerce selected upload and queue defaults', () => {
    const result = envValidationSchema.validate(requiredEnv, {
      allowUnknown: true,
      abortEarly: false,
    }) as ValidationResult<Record<string, unknown>>;
    if (result.error) throw result.error;
    expect(result.value.VIDEO_MAX_UPLOAD_BYTES).toBe(10_000_000_000);
    expect(result.value.VIDEO_PART_SIZE_BYTES).toBe(67_108_864);
    expect(result.value.QUEUE_REDIS_PORT).toBe(6379);
    expect(result.value.VIDEO_SESSION_TTL_SECONDS).toBe(86_400);
  });
});
