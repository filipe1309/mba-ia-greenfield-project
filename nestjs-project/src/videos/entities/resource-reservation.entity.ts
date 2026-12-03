import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Video } from './video.entity';
import { UploadSession } from './upload-session.entity';
import type { ProcessingBinding } from '../processing-binding';

@Entity('video_resource_reservations')
@Index('IDX_reservation_device_writer_lease', [
  'device_group',
  'writer_state',
  'lease_until',
])
@Index('IDX_reservation_video_generation', ['video_id', 'generation'])
@Index('IDX_reservation_upload', ['upload_session_id'])
@Check('CHK_reservation_generation', 'generation > 0')
@Check(
  'CHK_reservation_bytes_fence',
  'projected_bytes >= 0 AND materialized_bytes >= 0 AND fence >= 0',
)
@Check(
  'CHK_reservation_writer',
  `writer_state IN ('reserved','active','unresolved','quiescent','released')`,
)
@Check('CHK_reservation_device', 'length(device_group) > 0')
@Check(
  'CHK_reservation_upload_video',
  'upload_session_id IS NULL OR video_id IS NOT NULL',
)
export class ResourceReservation {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'uuid', nullable: true }) video_id: string | null;
  @Column({ type: 'integer', default: 1 }) generation: number;
  @Column({ type: 'uuid', nullable: true }) upload_session_id: string | null;
  @Column({ type: 'varchar', default: 'reserved' }) writer_state:
    | 'reserved'
    | 'active'
    | 'unresolved'
    | 'quiescent'
    | 'released';
  @Column({ type: 'timestamptz', nullable: true, select: false })
  last_signed_put_expires_at: Date | null;
  @Column({ type: 'varchar', select: false }) device_group: string;
  @Column({ type: 'bigint', default: '0', select: false }) fence: string;
  @Column({ type: 'timestamptz', nullable: true, select: false })
  lease_until: Date | null;
  @Column({ type: 'bigint', default: '0' }) projected_bytes: string;
  @Column({ type: 'bigint', default: '0' }) materialized_bytes: string;
  // Superseded, unmigrated registry prototype: deliberately NOT ORM mapped.
  // Keep the source type for the unused advanced path, without requiring a
  // nonexistent column on repository INSERT/UPDATE. No database data dropped.
  processing_binding: ProcessingBinding | null;
  @CreateDateColumn({ type: 'timestamptz' }) created_at: Date;
  @UpdateDateColumn({ type: 'timestamptz' }) updated_at: Date;
  @ManyToOne(() => Video, (video) => video.resource_reservations, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'video_id' })
  video: Video | null;
  @ManyToOne(() => UploadSession, (session) => session.resource_reservations, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn([
    { name: 'upload_session_id', referencedColumnName: 'id' },
    { name: 'video_id', referencedColumnName: 'video_id' },
    { name: 'generation', referencedColumnName: 'generation' },
  ])
  upload_session: UploadSession | null;
}
