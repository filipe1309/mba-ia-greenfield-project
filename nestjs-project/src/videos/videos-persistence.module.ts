import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Video } from './entities/video.entity';
import { UploadSession } from './entities/upload-session.entity';
import { ProcessingOutbox } from './entities/processing-outbox.entity';
import { ResourceReservation } from './entities/resource-reservation.entity';

// Persistence only. API routes, storage, broker and consumers belong to later SIs.
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Video,
      UploadSession,
      ProcessingOutbox,
      ResourceReservation,
    ]),
  ],
  exports: [TypeOrmModule],
})
export class VideosPersistenceModule {}
