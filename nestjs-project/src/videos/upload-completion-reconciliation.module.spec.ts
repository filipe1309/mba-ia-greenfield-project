import { Global, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { StorageModule } from '../storage/storage.module';
import { StorageService } from '../storage/storage.service';
import { UploadCompletionReconciliationModule } from './upload-completion-reconciliation.module';
import { UploadCompletionReconcilerService } from './upload-completion-reconciler.service';

@Global()
@Module({
  providers: [
    {
      provide: DataSource,
      useValue: {
        entityMetadatas: [],
        options: { type: 'postgres' },
        getRepository: jest.fn(),
      },
    },
  ],
  exports: [DataSource],
})
class TestDatabaseModule {}

@Module({
  providers: [{ provide: StorageService, useValue: { headObject: jest.fn() } }],
  exports: [StorageService],
})
class TestStorageModule {}

// Authored first, NOT RUN; module compilation is not tsc and is still runtime.
describe('UploadCompletionReconciliationModule', () => {
  it('should expose an idle injectable reconciler without HTTP/auth or automatic startup', async () => {
    const module = await Test.createTestingModule({
      imports: [TestDatabaseModule, UploadCompletionReconciliationModule],
    })
      .overrideModule(StorageModule)
      .useModule(TestStorageModule)
      .compile();
    try {
      const service = module.get(UploadCompletionReconcilerService);
      const cycle = jest.spyOn(service, 'cycle');
      await module.init();
      expect(cycle).not.toHaveBeenCalled();
      expect(() =>
        module.get<unknown>('AuthService', { strict: false }),
      ).toThrow();
    } finally {
      await module.close();
    }
  });
});
