import { Test } from '@nestjs/testing';
import { Global, Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { LeanMediaModule } from './lean-media.module';
import { LeanMediaProcessor } from './lean-media-processor';
import { MEDIA_PROCESSOR } from './processing-media';
import {
  STORAGE_INTERNAL_CLIENT,
  STORAGE_PUBLIC_CLIENT,
} from '../storage/storage.constants';
import storageConfig from '../config/storage.config';

@Global()
@Module({
  providers: [{ provide: DataSource, useValue: { transaction: jest.fn() } }],
  exports: [DataSource],
})
class TestDatabaseModule {}

// No context.init(): resolving production DI must not connect DB/S3/Redis.
// Authored offline, not executed.
describe('LeanMediaModule', () => {
  it('should compile the actual production graph without the unmigrated registry', async () => {
    const client = { send: jest.fn(), destroy: jest.fn() };
    const module = await Test.createTestingModule({
      imports: [TestDatabaseModule, LeanMediaModule],
    })
      .overrideProvider(storageConfig.KEY)
      .useValue({
        internalEndpoint: 'http://minio:9000',
        publicEndpoint: 'http://storage.example:9000',
        region: 'us-east-1',
        bucket: 'private',
        accessKey: 'test',
        secretKey: 'test-only',
        forcePathStyle: true,
        corsOrigins: ['http://example.test'],
      })
      .overrideProvider(STORAGE_INTERNAL_CLIENT)
      .useValue(client)
      .overrideProvider(STORAGE_PUBLIC_CLIENT)
      .useValue(client)
      .overrideProvider(DataSource)
      .useValue({ transaction: jest.fn() })
      .compile();
    try {
      expect(module.get(MEDIA_PROCESSOR)).toBeInstanceOf(LeanMediaProcessor);
      expect(client.send).not.toHaveBeenCalled();
    } finally {
      await module.close();
    }
  });
});
