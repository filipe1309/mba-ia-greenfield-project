import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateVideoPersistence1796004229596 implements MigrationInterface {
  name = 'CreateVideoPersistence1796004229596';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "video_resource_reservations" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "video_id" uuid NOT NULL, "generation" integer NOT NULL DEFAULT '1', "upload_session_id" uuid, "writer_state" character varying NOT NULL DEFAULT 'reserved', "last_signed_put_expires_at" TIMESTAMP WITH TIME ZONE, "device_group" character varying NOT NULL, "fence" bigint NOT NULL DEFAULT '0', "lease_until" TIMESTAMP WITH TIME ZONE, "projected_bytes" bigint NOT NULL DEFAULT '0', "materialized_bytes" bigint NOT NULL DEFAULT '0', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_reservation_device" CHECK (length(device_group) > 0), CONSTRAINT "CHK_reservation_writer" CHECK (writer_state IN ('reserved','active','unresolved','quiescent','released')), CONSTRAINT "CHK_reservation_bytes_fence" CHECK (projected_bytes >= 0 AND materialized_bytes >= 0 AND fence >= 0), CONSTRAINT "CHK_reservation_generation" CHECK (generation > 0), CONSTRAINT "PK_9f8ac22a9b3e1e5da4d3865e6ab" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_reservation_upload" ON "video_resource_reservations" ("upload_session_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_reservation_video_generation" ON "video_resource_reservations" ("video_id", "generation") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_reservation_device_writer_lease" ON "video_resource_reservations" ("device_group", "writer_state", "lease_until") `,
    );
    await queryRunner.query(
      `CREATE TABLE "video_upload_sessions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "video_id" uuid NOT NULL, "generation" integer NOT NULL DEFAULT '1', "status" character varying NOT NULL DEFAULT 'initiating', "upload_id" text, "expected_size" bigint NOT NULL, "part_size" integer NOT NULL DEFAULT '67108864', "part_count" integer NOT NULL, "manifest" jsonb, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT (now() + interval '24 hours'), "lease_token" uuid, "lease_until" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_upload_video_generation" UNIQUE ("video_id", "generation"), CONSTRAINT "CHK_upload_manifest" CHECK (CASE WHEN manifest IS NULL THEN status NOT IN ('completing','completed') ELSE status IN ('completing','completed') AND jsonb_typeof(manifest) = 'array' AND jsonb_array_length(manifest) = part_count END), CONSTRAINT "CHK_upload_deadline" CHECK (expires_at = created_at + interval '24 hours'), CONSTRAINT "CHK_upload_geometry" CHECK (expected_size BETWEEN 1 AND 10000000000 AND part_size = 67108864 AND part_count = (expected_size + part_size - 1) / part_size), CONSTRAINT "CHK_upload_generation" CHECK (generation > 0), CONSTRAINT "CHK_upload_status" CHECK (status IN ('initiating','uploading','completing','completed','aborting','aborted','expired')), CONSTRAINT "PK_5a2a42f1ce605d933b96cda5f9f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_upload_status_lease" ON "video_upload_sessions" ("status", "lease_until") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_upload_status_expiry" ON "video_upload_sessions" ("status", "expires_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "video_processing_outbox" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "video_id" uuid NOT NULL, "generation" integer NOT NULL DEFAULT '1', "event_type" character varying NOT NULL DEFAULT 'processing-requested', "payload_version" integer NOT NULL DEFAULT '1', "payload" jsonb NOT NULL, "available_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "dispatched_at" TIMESTAMP WITH TIME ZONE, "lease_token" uuid, "lease_until" TIMESTAMP WITH TIME ZONE, "publish_attempts" integer NOT NULL DEFAULT '0', "execution_attempts" integer NOT NULL DEFAULT '0', "next_attempt_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "terminal_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_outbox_intent" UNIQUE ("video_id", "generation", "event_type"), CONSTRAINT "CHK_outbox_payload" CHECK (jsonb_typeof(payload) = 'object' AND octet_length(payload::text) <= 65536), CONSTRAINT "CHK_outbox_attempts" CHECK (publish_attempts >= 0 AND execution_attempts BETWEEN 0 AND 5), CONSTRAINT "CHK_outbox_event_version" CHECK (event_type = 'processing-requested' AND payload_version = 1), CONSTRAINT "CHK_outbox_generation" CHECK (generation > 0), CONSTRAINT "PK_39dcfd3c9dbeb68310241a09b72" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_outbox_next_attempt" ON "video_processing_outbox" ("next_attempt_at", "terminal_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_outbox_available_lease_terminal" ON "video_processing_outbox" ("available_at", "lease_until", "terminal_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "videos" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "channel_id" uuid NOT NULL, "status" character varying NOT NULL DEFAULT 'draft', "generation" integer NOT NULL DEFAULT '1', "original_key" text NOT NULL, "original_size" bigint NOT NULL, "original_sha256" character varying(64), "duration" double precision, "metadata" jsonb, "playback_key" text, "thumbnail_key" text, "playback_size" bigint, "failure_code" character varying, "processing_fence" bigint NOT NULL DEFAULT '0', "lease_until" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_67f694817d0262c0bfcec39da21" UNIQUE ("original_key"), CONSTRAINT "CHK_videos_ready" CHECK (status <> 'ready' OR (playback_key IS NOT NULL AND thumbnail_key IS NOT NULL AND playback_size IS NOT NULL AND duration IS NOT NULL AND original_sha256 IS NOT NULL AND metadata IS NOT NULL AND jsonb_typeof(metadata->'playback') = 'object' AND processing_fence > 0)), CONSTRAINT "CHK_videos_metadata" CHECK (metadata IS NULL OR (jsonb_typeof(metadata) = 'object' AND metadata ?& ARRAY['original','playback'] AND metadata - ARRAY['original','playback'] = '{}'::jsonb AND jsonb_typeof(metadata->'original') = 'object' AND (metadata->'playback' = 'null'::jsonb OR jsonb_typeof(metadata->'playback') = 'object') AND octet_length(metadata::text) <= 65536)), CONSTRAINT "CHK_videos_sha256" CHECK (original_sha256 IS NULL OR original_sha256 ~ '^[a-f0-9]{64}$'), CONSTRAINT "CHK_videos_playback_size" CHECK (playback_size IS NULL OR playback_size > 0), CONSTRAINT "CHK_videos_duration" CHECK (duration IS NULL OR (duration > 0 AND duration < 'Infinity'::float8)), CONSTRAINT "CHK_videos_fence" CHECK (processing_fence >= 0), CONSTRAINT "CHK_videos_size" CHECK (original_size BETWEEN 1 AND 10000000000), CONSTRAINT "CHK_videos_generation" CHECK (generation > 0), CONSTRAINT "CHK_videos_status" CHECK (status IN ('draft','processing','ready','failed')), CONSTRAINT "PK_e4c86c0cf95aff16e9fb8220f6b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_videos_status_lease" ON "videos" ("status", "lease_until") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_videos_channel_status" ON "videos" ("channel_id", "status") `,
    );
    await queryRunner.query(
      `ALTER TABLE "video_resource_reservations" ADD CONSTRAINT "FK_d8eee2854ea709f29e0c327436d" FOREIGN KEY ("video_id") REFERENCES "videos"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "video_resource_reservations" ADD CONSTRAINT "FK_41e65da7ac7de9d8421e2834700" FOREIGN KEY ("upload_session_id") REFERENCES "video_upload_sessions"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "video_upload_sessions" ADD CONSTRAINT "FK_12e71fec3a0a52c5fafc6adb4ef" FOREIGN KEY ("video_id") REFERENCES "videos"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "video_processing_outbox" ADD CONSTRAINT "FK_b5164922ea5553e56eeb637863a" FOREIGN KEY ("video_id") REFERENCES "videos"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "videos" ADD CONSTRAINT "FK_023a8e4f3f1a34ff3d8ca04a4cc" FOREIGN KEY ("channel_id") REFERENCES "channels"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "videos" DROP CONSTRAINT "FK_023a8e4f3f1a34ff3d8ca04a4cc"`,
    );
    await queryRunner.query(
      `ALTER TABLE "video_processing_outbox" DROP CONSTRAINT "FK_b5164922ea5553e56eeb637863a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "video_upload_sessions" DROP CONSTRAINT "FK_12e71fec3a0a52c5fafc6adb4ef"`,
    );
    await queryRunner.query(
      `ALTER TABLE "video_resource_reservations" DROP CONSTRAINT "FK_41e65da7ac7de9d8421e2834700"`,
    );
    await queryRunner.query(
      `ALTER TABLE "video_resource_reservations" DROP CONSTRAINT "FK_d8eee2854ea709f29e0c327436d"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_videos_channel_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_videos_status_lease"`);
    await queryRunner.query(`DROP TABLE "videos"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_outbox_available_lease_terminal"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_outbox_next_attempt"`);
    await queryRunner.query(`DROP TABLE "video_processing_outbox"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_upload_status_expiry"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_upload_status_lease"`);
    await queryRunner.query(`DROP TABLE "video_upload_sessions"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_reservation_device_writer_lease"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_reservation_video_generation"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_reservation_upload"`);
    await queryRunner.query(`DROP TABLE "video_resource_reservations"`);
  }
}
