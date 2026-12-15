import { Test } from '@nestjs/testing';
import { Global, Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ProcessingFinalizerService } from './processing-finalizer.service';
import { ProcessingPersistenceModule } from './processing-persistence.module';

@Global()
@Module({
  providers: [
    {
      provide: DataSource,
      useValue: {
        entityMetadatas: [],
        options: { type: 'postgres' },
        getRepository: jest.fn(),
        isInitialized: false,
      },
    },
  ],
  exports: [DataSource],
})
class OfflineDatabaseModule {}

describe('ProcessingFinalizerService proof boundary (offline, not run)', () => {
  it('should resolve the finalizer from the actual persistence module without enabling a worker', async () => {
    const module = await Test.createTestingModule({
      imports: [OfflineDatabaseModule, ProcessingPersistenceModule],
    }).compile();
    try {
      expect(module.get(ProcessingFinalizerService)).toBeDefined();
    } finally {
      await module.close();
    }
  });

  it('should reject forged qualification before acquiring database locks', async () => {
    const transaction = jest.fn();
    const module = await Test.createTestingModule({
      providers: [
        ProcessingFinalizerService,
        { provide: DataSource, useValue: { transaction } },
      ],
    }).compile();
    try {
      const service = module.get(ProcessingFinalizerService);
      for (const media of [
        true,
        {},
        { qualified: true, metadata: {}, playbackSize: 1n },
      ]) {
        await expect(
          service.finalize({
            claim: {
              payload: {
                version: 1,
                videoId: '11111111-1111-4111-8111-111111111111',
                outboxId: '22222222-2222-4222-8222-222222222222',
                generation: 1,
                originalKey: 'original/video',
              },
              fence: '1',
              attempt: 1,
            },
            media,
            source: { sha256: 'a'.repeat(64) },
            playback: {},
            thumbnail: {},
            sourcePermit: { register: jest.fn() },
            artifactPermit: { register: jest.fn() },
          }),
        ).rejects.toThrow();
      }
      expect(transaction).not.toHaveBeenCalled();
    } finally {
      await module.close();
    }
  });
});
