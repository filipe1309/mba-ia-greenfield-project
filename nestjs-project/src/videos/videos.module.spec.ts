import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import storageConfig from '../config/storage.config';
import { VideosModule } from './videos.module';
import { VideosService } from './videos.service';
import { UploadCreationService } from './upload-creation.service';
import { UploadCompletionService } from './upload-completion.service';
import { VideoReadService } from './video-read.service';

const database = {
  options: { type: 'postgres' },
  entityMetadatas: [],
  getRepository: jest.fn(() => ({})),
  transaction: jest.fn(),
};
@Global()
@Module({
  providers: [{ provide: DataSource, useValue: database }],
  exports: [DataSource],
})
class DatabaseStubModule {}
describe('VideosModule', () => {
  const target = {
    name: 'storage',
    path: '/preflight/storage',
    deviceGroup: 'host-media',
    expectedDevice: '169',
    expectedUid: 1000,
    budget: 'host' as const,
    initialAvailableBytes: 60n * 1024n ** 3n,
    otherGrowthBytes: 0n,
  };
  it('compiles opt-in real configuration without HTTP, remote I/O or database writes', async () => {
    const module = await Test.createTestingModule({
      imports: [
        DatabaseStubModule,
        ConfigModule.forRoot({ isGlobal: true, load: [storageConfig] }),
        VideosModule.register([target], { storageTarget: 'storage' }),
      ],
    }).compile();
    try {
      expect(module.get(VideosService)).toBeInstanceOf(VideosService);
      expect(module.get(VideoReadService)).toBeInstanceOf(VideoReadService);
      expect(module.get(UploadCreationService)).toBeInstanceOf(
        UploadCreationService,
      );
      expect(module.get(UploadCompletionService)).toBeInstanceOf(
        UploadCompletionService,
      );
      expect(database.transaction).not.toHaveBeenCalled();
    } finally {
      await module.close();
    }
  });
  it('refuses a missing capacity target rather than measuring overlay by default', () => {
    expect(() =>
      VideosModule.register([target], { storageTarget: 'absent' }),
    ).toThrow('Explicit MinIO capacity target required');
  });
});
