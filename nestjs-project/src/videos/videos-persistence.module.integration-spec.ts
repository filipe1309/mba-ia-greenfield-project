import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import { createTestDataSource } from '../test/create-test-data-source';
import { Video } from './entities/video.entity';
import { UploadSession } from './entities/upload-session.entity';
import { ProcessingOutbox } from './entities/processing-outbox.entity';
import { ResourceReservation } from './entities/resource-reservation.entity';

describe('API persistence graph (integration)', () => {
  it('auto-loads the complete bidirectional graph through module DI without listening', async () => {
    const options = createTestDataSource([]).options;
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider('TypeOrmModuleOptions')
      .useValue({
        ...options,
        entities: [],
        autoLoadEntities: true,
        retryAttempts: 0,
      })
      .compile();
    try {
      const db = module.get(DataSource);
      for (const entity of [
        Video,
        UploadSession,
        ProcessingOutbox,
        ResourceReservation,
      ])
        expect(db.hasMetadata(entity)).toBe(true);
    } finally {
      await module.close();
    }
  });
});
