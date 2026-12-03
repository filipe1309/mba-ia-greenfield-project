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
import { Video } from './video.entity';
import { ResourceReservation } from './resource-reservation.entity';

export interface UploadManifestPart {
  partNumber: number;
  etag: string;
}

@Entity('video_upload_sessions')
@Unique('UQ_upload_video_generation', ['video_id', 'generation'])
@Unique('UQ_upload_binding', ['id', 'video_id', 'generation'])
@Index('IDX_upload_status_expiry', ['status', 'expires_at'])
@Index('IDX_upload_status_lease', ['status', 'lease_until'])
@Check(
  'CHK_upload_status',
  `status IN ('initiating','uploading','completing','completed','aborting','aborted','expired')`,
)
@Check('CHK_upload_generation', 'generation > 0')
@Check(
  'CHK_upload_geometry',
  'expected_size BETWEEN 1 AND 10000000000 AND part_size = 67108864 AND part_count = (expected_size + part_size - 1) / part_size',
)
@Check('CHK_upload_deadline', `expires_at = created_at + interval '24 hours'`)
@Check(
  'CHK_upload_manifest',
  `CASE WHEN manifest IS NULL THEN status NOT IN ('completing','completed') ELSE status IN ('completing','completed') AND jsonb_typeof(manifest) = 'array' AND jsonb_array_length(manifest) = part_count END`,
)
export class UploadSession {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'uuid' }) video_id: string;
  @Column({ type: 'integer', default: 1 }) generation: number;
  @Column({ type: 'varchar', default: 'initiating' }) status:
    | 'initiating'
    | 'uploading'
    | 'completing'
    | 'completed'
    | 'aborting'
    | 'aborted'
    | 'expired';
  @Column({ type: 'text', nullable: true, select: false }) upload_id:
    | string
    | null;
  @Column({ type: 'bigint' }) expected_size: string;
  @Column({ type: 'integer', default: 67108864 }) part_size: number;
  @Column({ type: 'integer' }) part_count: number;
  @Column({ type: 'jsonb', nullable: true, select: false }) manifest:
    | UploadManifestPart[]
    | null;
  @Column({
    type: 'timestamptz',
    default: () => "(now() + interval '24 hours')",
  })
  expires_at: Date;
  @Column({ type: 'uuid', nullable: true, select: false }) lease_token:
    | string
    | null;
  @Column({ type: 'timestamptz', nullable: true, select: false })
  lease_until: Date | null;
  @CreateDateColumn({ type: 'timestamptz' }) created_at: Date;
  @UpdateDateColumn({ type: 'timestamptz' }) updated_at: Date;
  @ManyToOne(() => Video, (video) => video.upload_sessions, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn([
    { name: 'video_id', referencedColumnName: 'id' },
    { name: 'expected_size', referencedColumnName: 'original_size' },
  ])
  video: Video;
  @OneToMany(
    () => ResourceReservation,
    (reservation) => reservation.upload_session,
  )
  resource_reservations: ResourceReservation[];
}
