import { User } from '../users/entities/user.entity';
import { Channel } from '../channels/entities/channel.entity';
import { RefreshToken } from '../auth/entities/refresh-token.entity';
import { VerificationToken } from '../auth/entities/verification-token.entity';
import { Video } from '../videos/entities/video.entity';
import { UploadSession } from '../videos/entities/upload-session.entity';
import { ProcessingOutbox } from '../videos/entities/processing-outbox.entity';
import { ResourceReservation } from '../videos/entities/resource-reservation.entity';

// Include the complete bidirectional relation graph in CLI and test sources.
export const PERSISTENCE_ENTITIES = [
  User,
  Channel,
  RefreshToken,
  VerificationToken,
  Video,
  UploadSession,
  ProcessingOutbox,
  ResourceReservation,
];
