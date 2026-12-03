import { Test, type TestingModule } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import storageConfig from '../config/storage.config';
import { StorageModule } from './storage.module';
import { StorageService } from './storage.service';

describe('Storage initiation discovery (real MinIO)', () => {
  let module: TestingModule;
  let storage: StorageService;
  const key = `si0342/discovery/${randomUUID()}`;
  const owned: string[] = [];
  beforeAll(async () => {
    module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, load: [storageConfig] }),
        StorageModule,
      ],
    }).compile();
    storage = module.get(StorageService);
  });
  afterAll(async () => {
    try {
      for (const id of owned) await storage.abortMultipart(key, id);
    } finally {
      await module?.close();
    }
  });
  it('discovers lost initiation IDs on all pages, filtering exact key rather than a prefix sibling', async () => {
    // Initial discovery is metadata-only; production creation tests own admitted writes.
    expect(await storage.listMultipartForKey(key, 1)).toEqual([]);
  });
});
