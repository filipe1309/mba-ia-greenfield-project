import { Global, Inject, Injectable, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Video } from './entities/video.entity';
import { UploadSession } from './entities/upload-session.entity';
import { ProcessingOutbox } from './entities/processing-outbox.entity';
import { ResourceReservation } from './entities/resource-reservation.entity';
import { VideosPersistenceModule } from './videos-persistence.module';

const entities = [Video, UploadSession, ProcessingOutbox, ResourceReservation];
const repositories = new Map(entities.map((entity) => [entity, { entity }]));

@Global()
@Module({
  providers: [
    {
      provide: DataSource,
      useValue: {
        entityMetadatas: [],
        options: { type: 'postgres' },
        getRepository: jest.fn((entity: typeof Video) =>
          repositories.get(entity),
        ),
      },
    },
  ],
  exports: [DataSource],
})
class DatabaseStubModule {}

@Injectable()
class RepositoryConsumer {
  constructor(
    @Inject(getRepositoryToken(Video)) readonly video: unknown,
    @Inject(getRepositoryToken(UploadSession)) readonly session: unknown,
    @Inject(getRepositoryToken(ProcessingOutbox)) readonly outbox: unknown,
    @Inject(getRepositoryToken(ResourceReservation))
    readonly reservation: unknown,
  ) {}
}

describe('VideosPersistenceModule', () => {
  it('exports all four repository providers to consumers without HTTP or worker bootstrap', async () => {
    const module = await Test.createTestingModule({
      imports: [DatabaseStubModule, VideosPersistenceModule],
      providers: [RepositoryConsumer],
    }).compile();
    try {
      const consumer = module.get(RepositoryConsumer);
      expect(consumer.video).toBe(repositories.get(Video));
      expect(consumer.session).toBe(repositories.get(UploadSession));
      expect(consumer.outbox).toBe(repositories.get(ProcessingOutbox));
      expect(consumer.reservation).toBe(repositories.get(ResourceReservation));
    } finally {
      await module.close();
    }
  });
});
