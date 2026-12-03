import { ConfigModule, type ConfigType } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { envValidationSchema } from './env.validation';
import storageConfig from './storage.config';
import queueConfig from './queue.config';
import mediaConfig from './media.config';
import resourcesConfig from './resources.config';
import { verifyDiscoveredTests } from '../../test/helpers/phase03-discovery';

describe('Phase03 configuration', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = {
      NODE_ENV: 'test',
      DB_USERNAME: 'test',
      DB_PASSWORD: 'test',
      DB_NAME: 'test',
      JWT_SECRET: 'test-access',
      JWT_REFRESH_SECRET: 'test-refresh',
      STORAGE_INTERNAL_ENDPOINT: 'http://minio:9000',
      STORAGE_PUBLIC_ENDPOINT: 'https://storage.example.test',
      STORAGE_REGION: 'us-east-1',
      STORAGE_BUCKET: 'streamtube-test',
      STORAGE_ACCESS_KEY: 'test-access-key',
      STORAGE_SECRET_KEY: 'test-secret-key',
      STORAGE_CORS_ORIGINS: 'http://localhost:3000,https://app.example.test',
      QUEUE_REDIS_HOST: 'redis',
    };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('should load independent storage endpoints and typed policies without I/O', async () => {
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          ignoreEnvFile: true,
          load: [storageConfig, queueConfig, mediaConfig, resourcesConfig],
          validationSchema: envValidationSchema,
          validationOptions: { allowUnknown: true, abortEarly: false },
        }),
      ],
    }).compile();
    try {
      const storage = module.get<ConfigType<typeof storageConfig>>(
        storageConfig.KEY,
      );
      const queue = module.get<ConfigType<typeof queueConfig>>(queueConfig.KEY);
      const media = module.get<ConfigType<typeof mediaConfig>>(mediaConfig.KEY);
      const resources = module.get<ConfigType<typeof resourcesConfig>>(
        resourcesConfig.KEY,
      );
      expect(storage.internalEndpoint).toBe('http://minio:9000');
      expect(storage.publicEndpoint).toBe('https://storage.example.test');
      expect(storage.forcePathStyle).toBe(true);
      expect(storage.corsOrigins).toEqual([
        'http://localhost:3000',
        'https://app.example.test',
      ]);
      expect(queue.redis).toEqual({ host: 'redis', port: 6379 });
      expect(queue.executionAttempts).toBe(5);
      expect(media.maxUploadBytes).toBe(10_000_000_000);
      expect(media.partSizeBytes).toBe(67_108_864);
      expect(media.sessionTtlSeconds).toBe(86_400);
      expect(resources.workerMemoryBytes).toBe(2_147_483_648);
      expect(resources.scratchDir).toBe('/scratch');
    } finally {
      await module.close();
    }
  });

  it.each([
    'STORAGE_BUCKET',
    'STORAGE_INTERNAL_ENDPOINT',
    'STORAGE_SECRET_KEY',
  ])(
    'should fail initialization when %s is absent without leaking credentials',
    async (key) => {
      delete process.env[key];
      await expect(
        ConfigModule.forRoot({
          ignoreEnvFile: true,
          load: [storageConfig],
          validationSchema: envValidationSchema,
          validationOptions: { allowUnknown: true, abortEarly: false },
        }),
      ).rejects.toThrow(key);
      const result = envValidationSchema.validate(process.env);
      expect(result.error?.message).not.toContain('test-secret-key');
      expect(result.error?.message).not.toContain('test-access-key');
    },
  );

  it('should not provide implicit credentials when a factory is used directly', () => {
    delete process.env.STORAGE_SECRET_KEY;
    expect(() => storageConfig()).toThrow('STORAGE_SECRET_KEY');
  });

  it.each([
    ['STORAGE_INTERNAL_ENDPOINT', 'http://user:private-secret@minio:9000'],
    ['STORAGE_BUCKET', 'private-secret!'],
    ['STORAGE_CORS_ORIGINS', '*'],
    ['STORAGE_CORS_ORIGINS', 'https://app.example.test/path'],
  ])('should reject unsafe %s without echoing its input', (key, value) => {
    process.env[key] = value;
    const result = envValidationSchema.validate(process.env, {
      allowUnknown: true,
      abortEarly: false,
    });
    expect(result.error?.message).toContain(key);
    expect(result.error?.message).not.toContain(value);
  });

  it('should require each expected test path in discovery', () => {
    const paths = ['src/config/phase03-config.spec.ts'];
    expect(verifyDiscoveredTests(JSON.stringify(paths), paths)).toEqual(paths);
    expect(() =>
      verifyDiscoveredTests(JSON.stringify(paths), ['src/missing.spec.ts']),
    ).toThrow('Expected test not discovered');
  });

  it.each(['[]', '{}', '[42]', 'invalid-json'])(
    'should reject empty or malformed discovery %s',
    (output) => {
      expect(() => verifyDiscoveredTests(output)).toThrow();
    },
  );
});
