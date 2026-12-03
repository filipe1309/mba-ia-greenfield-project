import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { Channel } from '../../channels/entities/channel.entity';
import type { VideoMetadata } from '../video-metadata';
import { VIDEO_METADATA_SHAPE_CHECK } from '../metadata-constraint';
import { UploadSession } from './upload-session.entity';
import { ProcessingOutbox } from './processing-outbox.entity';
import { ResourceReservation } from './resource-reservation.entity';

@Entity('videos')
@Unique('UQ_videos_declared_size', ['id', 'original_size'])
@Index('IDX_videos_channel_status', ['channel_id', 'status'])
@Index('IDX_videos_status_lease', ['status', 'lease_until'])
@Check('CHK_videos_status', `status IN ('draft','processing','ready','failed')`)
@Check('CHK_videos_generation', 'generation > 0')
@Check(
  'CHK_videos_title',
  `char_length(title) BETWEEN 1 AND 255 AND title !~ '^[[:space:]]|[[:space:]]$'`,
)
@Check('CHK_videos_size', 'original_size BETWEEN 1 AND 10000000000')
@Check('CHK_videos_fence', 'processing_fence >= 0')
@Check(
  'CHK_videos_duration',
  `duration IS NULL OR (duration > 0 AND duration < 'Infinity'::float8)`,
)
@Check('CHK_videos_playback_size', 'playback_size IS NULL OR playback_size > 0')
@Check(
  'CHK_videos_sha256',
  `original_sha256 IS NULL OR original_sha256 ~ '^[a-f0-9]{64}$'`,
)
@Check(
  'CHK_videos_metadata',
  `metadata IS NULL OR (jsonb_typeof(metadata) = 'object' AND metadata ?& ARRAY['original','playback'] AND metadata - ARRAY['original','playback'] = '{}'::jsonb AND jsonb_typeof(metadata->'original') = 'object' AND (metadata->'playback' = 'null'::jsonb OR jsonb_typeof(metadata->'playback') = 'object') AND octet_length(metadata::text) <= 65536)`,
)
@Check('CHK_videos_metadata_contract', VIDEO_METADATA_SHAPE_CHECK)
@Check(
  'CHK_videos_ready',
  `status <> 'ready' OR (playback_key IS NOT NULL AND thumbnail_key IS NOT NULL AND playback_size IS NOT NULL AND duration IS NOT NULL AND original_sha256 IS NOT NULL AND metadata IS NOT NULL AND jsonb_typeof(metadata->'playback') = 'object' AND processing_fence > 0)`,
)
export class Video {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'uuid' }) channel_id: string;
  @Column({ type: 'varchar', length: 255 }) title: string;
  @Column({ type: 'varchar', default: 'draft' }) status:
    | 'draft'
    | 'processing'
    | 'ready'
    | 'failed';
  @Column({ type: 'integer', default: 1 }) generation: number;
  @Column({ type: 'text', unique: true, select: false }) original_key: string;
  @Column({ type: 'bigint' }) original_size: string;
  @Column({ type: 'varchar', length: 64, nullable: true }) original_sha256:
    | string
    | null;
  @Column({ type: 'double precision', nullable: true }) duration: number | null;
  @Column({ type: 'jsonb', nullable: true }) metadata: VideoMetadata | null;
  @Column({ type: 'text', nullable: true, select: false }) playback_key:
    | string
    | null;
  @Column({ type: 'text', nullable: true, select: false }) thumbnail_key:
    | string
    | null;
  @Column({ type: 'bigint', nullable: true }) playback_size: string | null;
  @Column({ type: 'varchar', nullable: true }) failure_code: string | null;
  @Column({ type: 'bigint', default: '0', select: false })
  processing_fence: string;
  @Column({ type: 'timestamptz', nullable: true, select: false })
  lease_until: Date | null;
  @CreateDateColumn({ type: 'timestamptz' }) created_at: Date;
  @UpdateDateColumn({ type: 'timestamptz' }) updated_at: Date;
  @ManyToOne(() => Channel, (channel) => channel.videos, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'channel_id' })
  channel: Channel;
  @OneToMany(() => UploadSession, (session) => session.video)
  upload_sessions: UploadSession[];
  @OneToMany(() => ProcessingOutbox, (outbox) => outbox.video)
  processing_outbox: ProcessingOutbox[];
  @OneToMany(() => ResourceReservation, (reservation) => reservation.video)
  resource_reservations: ResourceReservation[];
}
