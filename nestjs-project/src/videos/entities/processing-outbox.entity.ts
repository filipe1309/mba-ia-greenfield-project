import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { Video } from './video.entity';

export interface ProcessingPayload {
  version: 1;
  outboxId: string;
  videoId: string;
  generation: number;
  originalKey: string;
}

@Entity('video_processing_outbox')
@Unique('UQ_outbox_intent', ['video_id', 'generation', 'event_type'])
@Index('IDX_outbox_available_lease_terminal', [
  'available_at',
  'lease_until',
  'terminal_at',
])
@Index('IDX_outbox_next_attempt', ['next_attempt_at', 'terminal_at'])
@Check('CHK_outbox_generation', 'generation > 0')
@Check(
  'CHK_outbox_event_version',
  `event_type = 'processing-requested' AND payload_version = 1`,
)
@Check(
  'CHK_outbox_attempts',
  'publish_attempts >= 0 AND execution_attempts BETWEEN 0 AND 5',
)
@Check(
  'CHK_outbox_payload',
  `jsonb_typeof(payload) = 'object' AND octet_length(payload::text) <= 65536`,
)
export class ProcessingOutbox {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'uuid' }) video_id: string;
  @Column({ type: 'integer', default: 1 }) generation: number;
  @Column({ type: 'varchar', default: 'processing-requested' })
  event_type: 'processing-requested';
  @Column({ type: 'integer', default: 1 }) payload_version: 1;
  @Column({ type: 'jsonb', select: false }) payload: ProcessingPayload;
  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  available_at: Date;
  @Column({ type: 'timestamptz', nullable: true }) dispatched_at: Date | null;
  @Column({ type: 'uuid', nullable: true, select: false }) lease_token:
    | string
    | null;
  @Column({ type: 'timestamptz', nullable: true, select: false })
  lease_until: Date | null;
  @Column({ type: 'integer', default: 0 }) publish_attempts: number;
  @Column({ type: 'integer', default: 0 }) execution_attempts: number;
  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  next_attempt_at: Date;
  @Column({ type: 'timestamptz', nullable: true }) terminal_at: Date | null;
  @CreateDateColumn({ type: 'timestamptz' }) created_at: Date;
  @UpdateDateColumn({ type: 'timestamptz' }) updated_at: Date;
  @ManyToOne(() => Video, (video) => video.processing_outbox, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'video_id' })
  video: Video;
}
