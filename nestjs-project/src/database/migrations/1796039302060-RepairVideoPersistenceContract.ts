import { MigrationInterface, QueryRunner } from 'typeorm';

export class RepairVideoPersistenceContract1796039302060 implements MigrationInterface {
  name = 'RepairVideoPersistenceContract1796039302060';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "video_resource_reservations" DROP CONSTRAINT "FK_41e65da7ac7de9d8421e2834700"`,
    );
    await queryRunner.query(
      `ALTER TABLE "video_upload_sessions" DROP CONSTRAINT "FK_12e71fec3a0a52c5fafc6adb4ef"`,
    );
    await queryRunner.query(
      `ALTER TABLE "videos" DROP CONSTRAINT "CHK_videos_metadata_shape"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_upload_status_expiry"`);
    await queryRunner.query(
      `ALTER TABLE "video_upload_sessions" ALTER COLUMN "expires_at" SET DEFAULT (now() + interval '24 hours')`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_upload_status_expiry" ON "video_upload_sessions" ("status", "expires_at") `,
    );
    await queryRunner.query(`ALTER TABLE "videos" ADD CONSTRAINT "CHK_videos_metadata_contract" CHECK (metadata IS NULL OR COALESCE(((jsonb_typeof((metadata->'original')) = 'object' AND (metadata->'original') ?& ARRAY['container','videoCodec','width','height','displayWidth','displayHeight','rotation','sampleAspectRatio','frameRate','duration','pixelFormat','colorSpace','colorTransfer','colorPrimaries','audio'] AND (metadata->'original') - ARRAY['container','videoCodec','width','height','displayWidth','displayHeight','rotation','sampleAspectRatio','frameRate','duration','pixelFormat','colorSpace','colorTransfer','colorPrimaries','audio'] = '{}'::jsonb
    AND ((((metadata->'original')->'container') #>> '{}') IN ('mp4','mov','matroska','webm'))
    AND ((((metadata->'original')->'videoCodec') #>> '{}') IN ('h264','hevc','vp8','vp9'))
    AND CASE WHEN jsonb_typeof(((metadata->'original')->'width')) = 'number' THEN (((metadata->'original')->'width')::text)::numeric > 0 AND (((metadata->'original')->'width')::text)::numeric <= 9007199254740991 AND trunc((((metadata->'original')->'width')::text)::numeric) = (((metadata->'original')->'width')::text)::numeric ELSE false END AND CASE WHEN jsonb_typeof(((metadata->'original')->'height')) = 'number' THEN (((metadata->'original')->'height')::text)::numeric > 0 AND (((metadata->'original')->'height')::text)::numeric <= 9007199254740991 AND trunc((((metadata->'original')->'height')::text)::numeric) = (((metadata->'original')->'height')::text)::numeric ELSE false END AND CASE WHEN jsonb_typeof(((metadata->'original')->'displayWidth')) = 'number' THEN (((metadata->'original')->'displayWidth')::text)::numeric > 0 AND (((metadata->'original')->'displayWidth')::text)::numeric <= 9007199254740991 AND trunc((((metadata->'original')->'displayWidth')::text)::numeric) = (((metadata->'original')->'displayWidth')::text)::numeric ELSE false END AND CASE WHEN jsonb_typeof(((metadata->'original')->'displayHeight')) = 'number' THEN (((metadata->'original')->'displayHeight')::text)::numeric > 0 AND (((metadata->'original')->'displayHeight')::text)::numeric <= 9007199254740991 AND trunc((((metadata->'original')->'displayHeight')::text)::numeric) = (((metadata->'original')->'displayHeight')::text)::numeric ELSE false END
    AND CASE WHEN jsonb_typeof(((metadata->'original')->'duration')) = 'number' THEN (((metadata->'original')->'duration')::text)::numeric > 0 AND (((metadata->'original')->'duration')::text)::numeric <= 1.7976931348623157e308 ELSE false END
    AND CASE WHEN jsonb_typeof(((metadata->'original')->'rotation')) = 'number' THEN (((metadata->'original')->'rotation')::text)::numeric >= 0 AND (((metadata->'original')->'rotation')::text)::numeric < 360 ELSE false END
    AND (jsonb_typeof(((metadata->'original')->'sampleAspectRatio')) = 'object' AND ((metadata->'original')->'sampleAspectRatio') ?& ARRAY['numerator','denominator'] AND ((metadata->'original')->'sampleAspectRatio') - ARRAY['numerator','denominator'] = '{}'::jsonb AND CASE WHEN CASE WHEN jsonb_typeof((((metadata->'original')->'sampleAspectRatio')->'numerator')) = 'number' THEN ((((metadata->'original')->'sampleAspectRatio')->'numerator')::text)::numeric > 0 AND ((((metadata->'original')->'sampleAspectRatio')->'numerator')::text)::numeric <= 9007199254740991 AND trunc(((((metadata->'original')->'sampleAspectRatio')->'numerator')::text)::numeric) = ((((metadata->'original')->'sampleAspectRatio')->'numerator')::text)::numeric ELSE false END AND CASE WHEN jsonb_typeof((((metadata->'original')->'sampleAspectRatio')->'denominator')) = 'number' THEN ((((metadata->'original')->'sampleAspectRatio')->'denominator')::text)::numeric > 0 AND ((((metadata->'original')->'sampleAspectRatio')->'denominator')::text)::numeric <= 9007199254740991 AND trunc(((((metadata->'original')->'sampleAspectRatio')->'denominator')::text)::numeric) = ((((metadata->'original')->'sampleAspectRatio')->'denominator')::text)::numeric ELSE false END THEN gcd(((((metadata->'original')->'sampleAspectRatio')->'numerator')::text)::numeric, ((((metadata->'original')->'sampleAspectRatio')->'denominator')::text)::numeric) = 1 ELSE false END) AND (jsonb_typeof(((metadata->'original')->'frameRate')) = 'object' AND ((metadata->'original')->'frameRate') ?& ARRAY['numerator','denominator'] AND ((metadata->'original')->'frameRate') - ARRAY['numerator','denominator'] = '{}'::jsonb AND CASE WHEN CASE WHEN jsonb_typeof((((metadata->'original')->'frameRate')->'numerator')) = 'number' THEN ((((metadata->'original')->'frameRate')->'numerator')::text)::numeric > 0 AND ((((metadata->'original')->'frameRate')->'numerator')::text)::numeric <= 9007199254740991 AND trunc(((((metadata->'original')->'frameRate')->'numerator')::text)::numeric) = ((((metadata->'original')->'frameRate')->'numerator')::text)::numeric ELSE false END AND CASE WHEN jsonb_typeof((((metadata->'original')->'frameRate')->'denominator')) = 'number' THEN ((((metadata->'original')->'frameRate')->'denominator')::text)::numeric > 0 AND ((((metadata->'original')->'frameRate')->'denominator')::text)::numeric <= 9007199254740991 AND trunc(((((metadata->'original')->'frameRate')->'denominator')::text)::numeric) = ((((metadata->'original')->'frameRate')->'denominator')::text)::numeric ELSE false END THEN gcd(((((metadata->'original')->'frameRate')->'numerator')::text)::numeric, ((((metadata->'original')->'frameRate')->'denominator')::text)::numeric) = 1 ELSE false END)
    AND jsonb_typeof(((metadata->'original')->'pixelFormat')) = 'string' AND (((metadata->'original')->'pixelFormat') #>> '{}') ~ '^[a-z0-9_]{1,32}$'
    AND (((metadata->'original')->'colorSpace') = 'null'::jsonb OR (((metadata->'original')->'colorSpace') #>> '{}') IN ('bt709','bt470bg','smpte170m','bt2020nc','bt2020c','rgb'))
    AND (((metadata->'original')->'colorTransfer') = 'null'::jsonb OR (((metadata->'original')->'colorTransfer') #>> '{}') IN ('bt709','smpte170m','iec61966-2-1','linear','smpte2084','arib-std-b67'))
    AND (((metadata->'original')->'colorPrimaries') = 'null'::jsonb OR (((metadata->'original')->'colorPrimaries') #>> '{}') IN ('bt709','bt470bg','smpte170m','bt2020'))
    AND (((metadata->'original')->'audio') = 'null'::jsonb OR (jsonb_typeof(((metadata->'original')->'audio')) = 'object' AND ((metadata->'original')->'audio') ?& ARRAY['codec','channels','sampleRate'] AND ((metadata->'original')->'audio') - ARRAY['codec','channels','sampleRate'] = '{}'::jsonb
      AND (((((metadata->'original')->'audio')->'codec') #>> '{}') IN ('aac','pcm','opus','vorbis'))
      AND CASE WHEN jsonb_typeof((((metadata->'original')->'audio')->'channels')) = 'number' THEN ((((metadata->'original')->'audio')->'channels')::text)::numeric > 0 AND ((((metadata->'original')->'audio')->'channels')::text)::numeric <= 9007199254740991 AND trunc(((((metadata->'original')->'audio')->'channels')::text)::numeric) = ((((metadata->'original')->'audio')->'channels')::text)::numeric ELSE false END AND CASE WHEN jsonb_typeof((((metadata->'original')->'audio')->'sampleRate')) = 'number' THEN ((((metadata->'original')->'audio')->'sampleRate')::text)::numeric > 0 AND ((((metadata->'original')->'audio')->'sampleRate')::text)::numeric <= 9007199254740991 AND trunc(((((metadata->'original')->'audio')->'sampleRate')::text)::numeric) = ((((metadata->'original')->'audio')->'sampleRate')::text)::numeric ELSE false END))) AND (metadata->'playback' = 'null'::jsonb OR ((jsonb_typeof((metadata->'playback')) = 'object' AND (metadata->'playback') ?& ARRAY['container','videoCodec','width','height','displayWidth','displayHeight','rotation','sampleAspectRatio','frameRate','duration','pixelFormat','colorSpace','colorTransfer','colorPrimaries','audio'] AND (metadata->'playback') - ARRAY['container','videoCodec','width','height','displayWidth','displayHeight','rotation','sampleAspectRatio','frameRate','duration','pixelFormat','colorSpace','colorTransfer','colorPrimaries','audio'] = '{}'::jsonb
    AND ((((metadata->'playback')->'container') #>> '{}') IN ('mp4','mov','matroska','webm'))
    AND ((((metadata->'playback')->'videoCodec') #>> '{}') IN ('h264','hevc','vp8','vp9'))
    AND CASE WHEN jsonb_typeof(((metadata->'playback')->'width')) = 'number' THEN (((metadata->'playback')->'width')::text)::numeric > 0 AND (((metadata->'playback')->'width')::text)::numeric <= 9007199254740991 AND trunc((((metadata->'playback')->'width')::text)::numeric) = (((metadata->'playback')->'width')::text)::numeric ELSE false END AND CASE WHEN jsonb_typeof(((metadata->'playback')->'height')) = 'number' THEN (((metadata->'playback')->'height')::text)::numeric > 0 AND (((metadata->'playback')->'height')::text)::numeric <= 9007199254740991 AND trunc((((metadata->'playback')->'height')::text)::numeric) = (((metadata->'playback')->'height')::text)::numeric ELSE false END AND CASE WHEN jsonb_typeof(((metadata->'playback')->'displayWidth')) = 'number' THEN (((metadata->'playback')->'displayWidth')::text)::numeric > 0 AND (((metadata->'playback')->'displayWidth')::text)::numeric <= 9007199254740991 AND trunc((((metadata->'playback')->'displayWidth')::text)::numeric) = (((metadata->'playback')->'displayWidth')::text)::numeric ELSE false END AND CASE WHEN jsonb_typeof(((metadata->'playback')->'displayHeight')) = 'number' THEN (((metadata->'playback')->'displayHeight')::text)::numeric > 0 AND (((metadata->'playback')->'displayHeight')::text)::numeric <= 9007199254740991 AND trunc((((metadata->'playback')->'displayHeight')::text)::numeric) = (((metadata->'playback')->'displayHeight')::text)::numeric ELSE false END
    AND CASE WHEN jsonb_typeof(((metadata->'playback')->'duration')) = 'number' THEN (((metadata->'playback')->'duration')::text)::numeric > 0 AND (((metadata->'playback')->'duration')::text)::numeric <= 1.7976931348623157e308 ELSE false END
    AND CASE WHEN jsonb_typeof(((metadata->'playback')->'rotation')) = 'number' THEN (((metadata->'playback')->'rotation')::text)::numeric >= 0 AND (((metadata->'playback')->'rotation')::text)::numeric < 360 ELSE false END
    AND (jsonb_typeof(((metadata->'playback')->'sampleAspectRatio')) = 'object' AND ((metadata->'playback')->'sampleAspectRatio') ?& ARRAY['numerator','denominator'] AND ((metadata->'playback')->'sampleAspectRatio') - ARRAY['numerator','denominator'] = '{}'::jsonb AND CASE WHEN CASE WHEN jsonb_typeof((((metadata->'playback')->'sampleAspectRatio')->'numerator')) = 'number' THEN ((((metadata->'playback')->'sampleAspectRatio')->'numerator')::text)::numeric > 0 AND ((((metadata->'playback')->'sampleAspectRatio')->'numerator')::text)::numeric <= 9007199254740991 AND trunc(((((metadata->'playback')->'sampleAspectRatio')->'numerator')::text)::numeric) = ((((metadata->'playback')->'sampleAspectRatio')->'numerator')::text)::numeric ELSE false END AND CASE WHEN jsonb_typeof((((metadata->'playback')->'sampleAspectRatio')->'denominator')) = 'number' THEN ((((metadata->'playback')->'sampleAspectRatio')->'denominator')::text)::numeric > 0 AND ((((metadata->'playback')->'sampleAspectRatio')->'denominator')::text)::numeric <= 9007199254740991 AND trunc(((((metadata->'playback')->'sampleAspectRatio')->'denominator')::text)::numeric) = ((((metadata->'playback')->'sampleAspectRatio')->'denominator')::text)::numeric ELSE false END THEN gcd(((((metadata->'playback')->'sampleAspectRatio')->'numerator')::text)::numeric, ((((metadata->'playback')->'sampleAspectRatio')->'denominator')::text)::numeric) = 1 ELSE false END) AND (jsonb_typeof(((metadata->'playback')->'frameRate')) = 'object' AND ((metadata->'playback')->'frameRate') ?& ARRAY['numerator','denominator'] AND ((metadata->'playback')->'frameRate') - ARRAY['numerator','denominator'] = '{}'::jsonb AND CASE WHEN CASE WHEN jsonb_typeof((((metadata->'playback')->'frameRate')->'numerator')) = 'number' THEN ((((metadata->'playback')->'frameRate')->'numerator')::text)::numeric > 0 AND ((((metadata->'playback')->'frameRate')->'numerator')::text)::numeric <= 9007199254740991 AND trunc(((((metadata->'playback')->'frameRate')->'numerator')::text)::numeric) = ((((metadata->'playback')->'frameRate')->'numerator')::text)::numeric ELSE false END AND CASE WHEN jsonb_typeof((((metadata->'playback')->'frameRate')->'denominator')) = 'number' THEN ((((metadata->'playback')->'frameRate')->'denominator')::text)::numeric > 0 AND ((((metadata->'playback')->'frameRate')->'denominator')::text)::numeric <= 9007199254740991 AND trunc(((((metadata->'playback')->'frameRate')->'denominator')::text)::numeric) = ((((metadata->'playback')->'frameRate')->'denominator')::text)::numeric ELSE false END THEN gcd(((((metadata->'playback')->'frameRate')->'numerator')::text)::numeric, ((((metadata->'playback')->'frameRate')->'denominator')::text)::numeric) = 1 ELSE false END)
    AND jsonb_typeof(((metadata->'playback')->'pixelFormat')) = 'string' AND (((metadata->'playback')->'pixelFormat') #>> '{}') ~ '^[a-z0-9_]{1,32}$'
    AND (((metadata->'playback')->'colorSpace') = 'null'::jsonb OR (((metadata->'playback')->'colorSpace') #>> '{}') IN ('bt709','bt470bg','smpte170m','bt2020nc','bt2020c','rgb'))
    AND (((metadata->'playback')->'colorTransfer') = 'null'::jsonb OR (((metadata->'playback')->'colorTransfer') #>> '{}') IN ('bt709','smpte170m','iec61966-2-1','linear','smpte2084','arib-std-b67'))
    AND (((metadata->'playback')->'colorPrimaries') = 'null'::jsonb OR (((metadata->'playback')->'colorPrimaries') #>> '{}') IN ('bt709','bt470bg','smpte170m','bt2020'))
    AND (((metadata->'playback')->'audio') = 'null'::jsonb OR (jsonb_typeof(((metadata->'playback')->'audio')) = 'object' AND ((metadata->'playback')->'audio') ?& ARRAY['codec','channels','sampleRate'] AND ((metadata->'playback')->'audio') - ARRAY['codec','channels','sampleRate'] = '{}'::jsonb
      AND (((((metadata->'playback')->'audio')->'codec') #>> '{}') IN ('aac','pcm','opus','vorbis'))
      AND CASE WHEN jsonb_typeof((((metadata->'playback')->'audio')->'channels')) = 'number' THEN ((((metadata->'playback')->'audio')->'channels')::text)::numeric > 0 AND ((((metadata->'playback')->'audio')->'channels')::text)::numeric <= 9007199254740991 AND trunc(((((metadata->'playback')->'audio')->'channels')::text)::numeric) = ((((metadata->'playback')->'audio')->'channels')::text)::numeric ELSE false END AND CASE WHEN jsonb_typeof((((metadata->'playback')->'audio')->'sampleRate')) = 'number' THEN ((((metadata->'playback')->'audio')->'sampleRate')::text)::numeric > 0 AND ((((metadata->'playback')->'audio')->'sampleRate')::text)::numeric <= 9007199254740991 AND trunc(((((metadata->'playback')->'audio')->'sampleRate')::text)::numeric) = ((((metadata->'playback')->'audio')->'sampleRate')::text)::numeric ELSE false END)))
    AND ((metadata->'playback')->'container') = '"mp4"'::jsonb
    AND ((metadata->'playback')->'videoCodec') = '"h264"'::jsonb
    AND ((metadata->'playback')->'pixelFormat') = '"yuv420p"'::jsonb
    AND ((metadata->'playback')->'rotation') = '0'::jsonb
    AND ((metadata->'playback')->'sampleAspectRatio') = '{"numerator":1,"denominator":1}'::jsonb
    AND CASE WHEN CASE WHEN jsonb_typeof(((metadata->'playback')->'width')) = 'number' THEN (((metadata->'playback')->'width')::text)::numeric > 0 AND (((metadata->'playback')->'width')::text)::numeric <= 9007199254740991 AND trunc((((metadata->'playback')->'width')::text)::numeric) = (((metadata->'playback')->'width')::text)::numeric ELSE false END THEN mod((((metadata->'playback')->'width')::text)::numeric, 2) = 0 ELSE false END AND CASE WHEN CASE WHEN jsonb_typeof(((metadata->'playback')->'height')) = 'number' THEN (((metadata->'playback')->'height')::text)::numeric > 0 AND (((metadata->'playback')->'height')::text)::numeric <= 9007199254740991 AND trunc((((metadata->'playback')->'height')::text)::numeric) = (((metadata->'playback')->'height')::text)::numeric ELSE false END THEN mod((((metadata->'playback')->'height')::text)::numeric, 2) = 0 ELSE false END
    AND ((metadata->'playback')->'displayWidth') = ((metadata->'playback')->'width') AND ((metadata->'playback')->'displayHeight') = ((metadata->'playback')->'height')
    AND (((metadata->'playback')->'audio') = 'null'::jsonb OR ((((metadata->'playback')->'audio')->'codec') = '"aac"'::jsonb AND (((metadata->'playback')->'audio')->'channels') IN ('1'::jsonb,'2'::jsonb)))
    AND (((metadata->'playback')->'colorTransfer') = 'null'::jsonb OR (((metadata->'playback')->'colorTransfer') #>> '{}') IN ('bt709','smpte170m','iec61966-2-1','linear'))))), false))`);
    await queryRunner.query(
      `ALTER TABLE "video_upload_sessions" ADD CONSTRAINT "UQ_upload_binding" UNIQUE ("id", "video_id", "generation")`,
    );
    await queryRunner.query(
      `ALTER TABLE "videos" ADD CONSTRAINT "UQ_videos_declared_size" UNIQUE ("id", "original_size")`,
    );
    await queryRunner.query(
      `ALTER TABLE "video_resource_reservations" ADD CONSTRAINT "FK_4496adcaa0d6b08de81a8fe395e" FOREIGN KEY ("upload_session_id", "video_id", "generation") REFERENCES "video_upload_sessions"("id","video_id","generation") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "video_upload_sessions" ADD CONSTRAINT "FK_07036c817c404dec6cf772a6595" FOREIGN KEY ("video_id", "expected_size") REFERENCES "videos"("id","original_size") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "video_upload_sessions" DROP CONSTRAINT "FK_07036c817c404dec6cf772a6595"`,
    );
    await queryRunner.query(
      `ALTER TABLE "video_resource_reservations" DROP CONSTRAINT "FK_4496adcaa0d6b08de81a8fe395e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "videos" DROP CONSTRAINT "UQ_videos_declared_size"`,
    );
    await queryRunner.query(
      `ALTER TABLE "video_upload_sessions" DROP CONSTRAINT "UQ_upload_binding"`,
    );
    await queryRunner.query(
      `ALTER TABLE "videos" DROP CONSTRAINT "CHK_videos_metadata_contract"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_upload_status_expiry"`);
    await queryRunner.query(
      `ALTER TABLE "video_upload_sessions" ALTER COLUMN "expires_at" SET DEFAULT (now() + '24:00:00')`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_upload_status_expiry" ON "video_upload_sessions" ("status", "expires_at") `,
    );
    await queryRunner.query(`ALTER TABLE "videos" ADD CONSTRAINT "CHK_videos_metadata_shape" CHECK (((metadata IS NULL) OR COALESCE(((jsonb_typeof((metadata -> 'original'::text)) = 'object'::text) AND ((metadata -> 'original'::text) ?& ARRAY['container'::text, 'videoCodec'::text, 'width'::text, 'height'::text, 'displayWidth'::text, 'displayHeight'::text, 'rotation'::text, 'sampleAspectRatio'::text, 'frameRate'::text, 'duration'::text, 'pixelFormat'::text, 'colorSpace'::text, 'colorTransfer'::text, 'colorPrimaries'::text, 'audio'::text]) AND (((metadata -> 'original'::text) - ARRAY['container'::text, 'videoCodec'::text, 'width'::text, 'height'::text, 'displayWidth'::text, 'displayHeight'::text, 'rotation'::text, 'sampleAspectRatio'::text, 'frameRate'::text, 'duration'::text, 'pixelFormat'::text, 'colorSpace'::text, 'colorTransfer'::text, 'colorPrimaries'::text, 'audio'::text]) = '{}'::jsonb) AND ((((metadata -> 'original'::text) -> 'container'::text) #>> '{}'::text[]) = ANY (ARRAY['mp4'::text, 'mov'::text, 'matroska'::text, 'webm'::text])) AND ((((metadata -> 'original'::text) -> 'videoCodec'::text) #>> '{}'::text[]) = ANY (ARRAY['h264'::text, 'hevc'::text, 'vp8'::text, 'vp9'::text])) AND
CASE
    WHEN (jsonb_typeof(((metadata -> 'original'::text) -> 'width'::text)) = 'number'::text) THEN ((((((metadata -> 'original'::text) -> 'width'::text))::text)::numeric > (0)::numeric) AND (((((metadata -> 'original'::text) -> 'width'::text))::text)::numeric <= ('9007199254740991'::bigint)::numeric) AND (trunc(((((metadata -> 'original'::text) -> 'width'::text))::text)::numeric) = ((((metadata -> 'original'::text) -> 'width'::text))::text)::numeric))
    ELSE false
END AND
CASE
    WHEN (jsonb_typeof(((metadata -> 'original'::text) -> 'height'::text)) = 'number'::text) THEN ((((((metadata -> 'original'::text) -> 'height'::text))::text)::numeric > (0)::numeric) AND (((((metadata -> 'original'::text) -> 'height'::text))::text)::numeric <= ('9007199254740991'::bigint)::numeric) AND (trunc(((((metadata -> 'original'::text) -> 'height'::text))::text)::numeric) = ((((metadata -> 'original'::text) -> 'height'::text))::text)::numeric))
    ELSE false
END AND
CASE
    WHEN (jsonb_typeof(((metadata -> 'original'::text) -> 'displayWidth'::text)) = 'number'::text) THEN ((((((metadata -> 'original'::text) -> 'displayWidth'::text))::text)::numeric > (0)::numeric) AND (((((metadata -> 'original'::text) -> 'displayWidth'::text))::text)::numeric <= ('9007199254740991'::bigint)::numeric) AND (trunc(((((metadata -> 'original'::text) -> 'displayWidth'::text))::text)::numeric) = ((((metadata -> 'original'::text) -> 'displayWidth'::text))::text)::numeric))
    ELSE false
END AND
CASE
    WHEN (jsonb_typeof(((metadata -> 'original'::text) -> 'displayHeight'::text)) = 'number'::text) THEN ((((((metadata -> 'original'::text) -> 'displayHeight'::text))::text)::numeric > (0)::numeric) AND (((((metadata -> 'original'::text) -> 'displayHeight'::text))::text)::numeric <= ('9007199254740991'::bigint)::numeric) AND (trunc(((((metadata -> 'original'::text) -> 'displayHeight'::text))::text)::numeric) = ((((metadata -> 'original'::text) -> 'displayHeight'::text))::text)::numeric))
    ELSE false
END AND
CASE
    WHEN (jsonb_typeof(((metadata -> 'original'::text) -> 'duration'::text)) = 'number'::text) THEN ((((((metadata -> 'original'::text) -> 'duration'::text))::text)::numeric > (0)::numeric) AND (((((metadata -> 'original'::text) -> 'duration'::text))::text)::numeric <= '179769313486231570000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000'::numeric))
    ELSE false
END AND
CASE
    WHEN (jsonb_typeof(((metadata -> 'original'::text) -> 'rotation'::text)) = 'number'::text) THEN ((((((metadata -> 'original'::text) -> 'rotation'::text))::text)::numeric >= (0)::numeric) AND (((((metadata -> 'original'::text) -> 'rotation'::text))::text)::numeric < (360)::numeric))
    ELSE false
END AND ((jsonb_typeof(((metadata -> 'original'::text) -> 'sampleAspectRatio'::text)) = 'object'::text) AND (((metadata -> 'original'::text) -> 'sampleAspectRatio'::text) ?& ARRAY['numerator'::text, 'denominator'::text]) AND ((((metadata -> 'original'::text) -> 'sampleAspectRatio'::text) - ARRAY['numerator'::text, 'denominator'::text]) = '{}'::jsonb) AND
CASE
    WHEN (jsonb_typeof((((metadata -> 'original'::text) -> 'sampleAspectRatio'::text) -> 'numerator'::text)) = 'number'::text) THEN (((((((metadata -> 'original'::text) -> 'sampleAspectRatio'::text) -> 'numerator'::text))::text)::numeric > (0)::numeric) AND ((((((metadata -> 'original'::text) -> 'sampleAspectRatio'::text) -> 'numerator'::text))::text)::numeric <= ('9007199254740991'::bigint)::numeric) AND (trunc((((((metadata -> 'original'::text) -> 'sampleAspectRatio'::text) -> 'numerator'::text))::text)::numeric) = (((((metadata -> 'original'::text) -> 'sampleAspectRatio'::text) -> 'numerator'::text))::text)::numeric))
    ELSE false
END AND
CASE
    WHEN (jsonb_typeof((((metadata -> 'original'::text) -> 'sampleAspectRatio'::text) -> 'denominator'::text)) = 'number'::text) THEN (((((((metadata -> 'original'::text) -> 'sampleAspectRatio'::text) -> 'denominator'::text))::text)::numeric > (0)::numeric) AND ((((((metadata -> 'original'::text) -> 'sampleAspectRatio'::text) -> 'denominator'::text))::text)::numeric <= ('9007199254740991'::bigint)::numeric) AND (trunc((((((metadata -> 'original'::text) -> 'sampleAspectRatio'::text) -> 'denominator'::text))::text)::numeric) = (((((metadata -> 'original'::text) -> 'sampleAspectRatio'::text) -> 'denominator'::text))::text)::numeric))
    ELSE false
END) AND ((jsonb_typeof(((metadata -> 'original'::text) -> 'frameRate'::text)) = 'object'::text) AND (((metadata -> 'original'::text) -> 'frameRate'::text) ?& ARRAY['numerator'::text, 'denominator'::text]) AND ((((metadata -> 'original'::text) -> 'frameRate'::text) - ARRAY['numerator'::text, 'denominator'::text]) = '{}'::jsonb) AND
CASE
    WHEN (jsonb_typeof((((metadata -> 'original'::text) -> 'frameRate'::text) -> 'numerator'::text)) = 'number'::text) THEN (((((((metadata -> 'original'::text) -> 'frameRate'::text) -> 'numerator'::text))::text)::numeric > (0)::numeric) AND ((((((metadata -> 'original'::text) -> 'frameRate'::text) -> 'numerator'::text))::text)::numeric <= ('9007199254740991'::bigint)::numeric) AND (trunc((((((metadata -> 'original'::text) -> 'frameRate'::text) -> 'numerator'::text))::text)::numeric) = (((((metadata -> 'original'::text) -> 'frameRate'::text) -> 'numerator'::text))::text)::numeric))
    ELSE false
END AND
CASE
    WHEN (jsonb_typeof((((metadata -> 'original'::text) -> 'frameRate'::text) -> 'denominator'::text)) = 'number'::text) THEN (((((((metadata -> 'original'::text) -> 'frameRate'::text) -> 'denominator'::text))::text)::numeric > (0)::numeric) AND ((((((metadata -> 'original'::text) -> 'frameRate'::text) -> 'denominator'::text))::text)::numeric <= ('9007199254740991'::bigint)::numeric) AND (trunc((((((metadata -> 'original'::text) -> 'frameRate'::text) -> 'denominator'::text))::text)::numeric) = (((((metadata -> 'original'::text) -> 'frameRate'::text) -> 'denominator'::text))::text)::numeric))
    ELSE false
END) AND ((((metadata -> 'original'::text) -> 'pixelFormat'::text) #>> '{}'::text[]) ~ '^[a-z0-9_]{1,32}$'::text) AND ((((metadata -> 'original'::text) -> 'colorSpace'::text) = 'null'::jsonb) OR ((((metadata -> 'original'::text) -> 'colorSpace'::text) #>> '{}'::text[]) = ANY (ARRAY['bt709'::text, 'bt470bg'::text, 'smpte170m'::text, 'bt2020nc'::text, 'bt2020c'::text, 'rgb'::text]))) AND ((((metadata -> 'original'::text) -> 'colorTransfer'::text) = 'null'::jsonb) OR ((((metadata -> 'original'::text) -> 'colorTransfer'::text) #>> '{}'::text[]) = ANY (ARRAY['bt709'::text, 'smpte170m'::text, 'iec61966-2-1'::text, 'linear'::text, 'smpte2084'::text, 'arib-std-b67'::text]))) AND ((((metadata -> 'original'::text) -> 'colorPrimaries'::text) = 'null'::jsonb) OR ((((metadata -> 'original'::text) -> 'colorPrimaries'::text) #>> '{}'::text[]) = ANY (ARRAY['bt709'::text, 'bt470bg'::text, 'smpte170m'::text, 'bt2020'::text]))) AND ((((metadata -> 'original'::text) -> 'audio'::text) = 'null'::jsonb) OR ((jsonb_typeof(((metadata -> 'original'::text) -> 'audio'::text)) = 'object'::text) AND (((metadata -> 'original'::text) -> 'audio'::text) ?& ARRAY['codec'::text, 'channels'::text, 'sampleRate'::text]) AND ((((metadata -> 'original'::text) -> 'audio'::text) - ARRAY['codec'::text, 'channels'::text, 'sampleRate'::text]) = '{}'::jsonb) AND (((((metadata -> 'original'::text) -> 'audio'::text) -> 'codec'::text) #>> '{}'::text[]) = ANY (ARRAY['aac'::text, 'pcm'::text, 'opus'::text, 'vorbis'::text])) AND
CASE
    WHEN (jsonb_typeof((((metadata -> 'original'::text) -> 'audio'::text) -> 'channels'::text)) = 'number'::text) THEN (((((((metadata -> 'original'::text) -> 'audio'::text) -> 'channels'::text))::text)::numeric > (0)::numeric) AND ((((((metadata -> 'original'::text) -> 'audio'::text) -> 'channels'::text))::text)::numeric <= ('9007199254740991'::bigint)::numeric) AND (trunc((((((metadata -> 'original'::text) -> 'audio'::text) -> 'channels'::text))::text)::numeric) = (((((metadata -> 'original'::text) -> 'audio'::text) -> 'channels'::text))::text)::numeric))
    ELSE false
END AND
CASE
    WHEN (jsonb_typeof((((metadata -> 'original'::text) -> 'audio'::text) -> 'sampleRate'::text)) = 'number'::text) THEN (((((((metadata -> 'original'::text) -> 'audio'::text) -> 'sampleRate'::text))::text)::numeric > (0)::numeric) AND ((((((metadata -> 'original'::text) -> 'audio'::text) -> 'sampleRate'::text))::text)::numeric <= ('9007199254740991'::bigint)::numeric) AND (trunc((((((metadata -> 'original'::text) -> 'audio'::text) -> 'sampleRate'::text))::text)::numeric) = (((((metadata -> 'original'::text) -> 'audio'::text) -> 'sampleRate'::text))::text)::numeric))
    ELSE false
END)) AND (((metadata -> 'playback'::text) = 'null'::jsonb) OR ((jsonb_typeof((metadata -> 'playback'::text)) = 'object'::text) AND ((metadata -> 'playback'::text) ?& ARRAY['container'::text, 'videoCodec'::text, 'width'::text, 'height'::text, 'displayWidth'::text, 'displayHeight'::text, 'rotation'::text, 'sampleAspectRatio'::text, 'frameRate'::text, 'duration'::text, 'pixelFormat'::text, 'colorSpace'::text, 'colorTransfer'::text, 'colorPrimaries'::text, 'audio'::text]) AND (((metadata -> 'playback'::text) - ARRAY['container'::text, 'videoCodec'::text, 'width'::text, 'height'::text, 'displayWidth'::text, 'displayHeight'::text, 'rotation'::text, 'sampleAspectRatio'::text, 'frameRate'::text, 'duration'::text, 'pixelFormat'::text, 'colorSpace'::text, 'colorTransfer'::text, 'colorPrimaries'::text, 'audio'::text]) = '{}'::jsonb) AND ((((metadata -> 'playback'::text) -> 'container'::text) #>> '{}'::text[]) = ANY (ARRAY['mp4'::text, 'mov'::text, 'matroska'::text, 'webm'::text])) AND ((((metadata -> 'playback'::text) -> 'videoCodec'::text) #>> '{}'::text[]) = ANY (ARRAY['h264'::text, 'hevc'::text, 'vp8'::text, 'vp9'::text])) AND
CASE
    WHEN (jsonb_typeof(((metadata -> 'playback'::text) -> 'width'::text)) = 'number'::text) THEN ((((((metadata -> 'playback'::text) -> 'width'::text))::text)::numeric > (0)::numeric) AND (((((metadata -> 'playback'::text) -> 'width'::text))::text)::numeric <= ('9007199254740991'::bigint)::numeric) AND (trunc(((((metadata -> 'playback'::text) -> 'width'::text))::text)::numeric) = ((((metadata -> 'playback'::text) -> 'width'::text))::text)::numeric))
    ELSE false
END AND
CASE
    WHEN (jsonb_typeof(((metadata -> 'playback'::text) -> 'height'::text)) = 'number'::text) THEN ((((((metadata -> 'playback'::text) -> 'height'::text))::text)::numeric > (0)::numeric) AND (((((metadata -> 'playback'::text) -> 'height'::text))::text)::numeric <= ('9007199254740991'::bigint)::numeric) AND (trunc(((((metadata -> 'playback'::text) -> 'height'::text))::text)::numeric) = ((((metadata -> 'playback'::text) -> 'height'::text))::text)::numeric))
    ELSE false
END AND
CASE
    WHEN (jsonb_typeof(((metadata -> 'playback'::text) -> 'displayWidth'::text)) = 'number'::text) THEN ((((((metadata -> 'playback'::text) -> 'displayWidth'::text))::text)::numeric > (0)::numeric) AND (((((metadata -> 'playback'::text) -> 'displayWidth'::text))::text)::numeric <= ('9007199254740991'::bigint)::numeric) AND (trunc(((((metadata -> 'playback'::text) -> 'displayWidth'::text))::text)::numeric) = ((((metadata -> 'playback'::text) -> 'displayWidth'::text))::text)::numeric))
    ELSE false
END AND
CASE
    WHEN (jsonb_typeof(((metadata -> 'playback'::text) -> 'displayHeight'::text)) = 'number'::text) THEN ((((((metadata -> 'playback'::text) -> 'displayHeight'::text))::text)::numeric > (0)::numeric) AND (((((metadata -> 'playback'::text) -> 'displayHeight'::text))::text)::numeric <= ('9007199254740991'::bigint)::numeric) AND (trunc(((((metadata -> 'playback'::text) -> 'displayHeight'::text))::text)::numeric) = ((((metadata -> 'playback'::text) -> 'displayHeight'::text))::text)::numeric))
    ELSE false
END AND
CASE
    WHEN (jsonb_typeof(((metadata -> 'playback'::text) -> 'duration'::text)) = 'number'::text) THEN ((((((metadata -> 'playback'::text) -> 'duration'::text))::text)::numeric > (0)::numeric) AND (((((metadata -> 'playback'::text) -> 'duration'::text))::text)::numeric <= '179769313486231570000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000'::numeric))
    ELSE false
END AND
CASE
    WHEN (jsonb_typeof(((metadata -> 'playback'::text) -> 'rotation'::text)) = 'number'::text) THEN ((((((metadata -> 'playback'::text) -> 'rotation'::text))::text)::numeric >= (0)::numeric) AND (((((metadata -> 'playback'::text) -> 'rotation'::text))::text)::numeric < (360)::numeric))
    ELSE false
END AND ((jsonb_typeof(((metadata -> 'playback'::text) -> 'sampleAspectRatio'::text)) = 'object'::text) AND (((metadata -> 'playback'::text) -> 'sampleAspectRatio'::text) ?& ARRAY['numerator'::text, 'denominator'::text]) AND ((((metadata -> 'playback'::text) -> 'sampleAspectRatio'::text) - ARRAY['numerator'::text, 'denominator'::text]) = '{}'::jsonb) AND
CASE
    WHEN (jsonb_typeof((((metadata -> 'playback'::text) -> 'sampleAspectRatio'::text) -> 'numerator'::text)) = 'number'::text) THEN (((((((metadata -> 'playback'::text) -> 'sampleAspectRatio'::text) -> 'numerator'::text))::text)::numeric > (0)::numeric) AND ((((((metadata -> 'playback'::text) -> 'sampleAspectRatio'::text) -> 'numerator'::text))::text)::numeric <= ('9007199254740991'::bigint)::numeric) AND (trunc((((((metadata -> 'playback'::text) -> 'sampleAspectRatio'::text) -> 'numerator'::text))::text)::numeric) = (((((metadata -> 'playback'::text) -> 'sampleAspectRatio'::text) -> 'numerator'::text))::text)::numeric))
    ELSE false
END AND
CASE
    WHEN (jsonb_typeof((((metadata -> 'playback'::text) -> 'sampleAspectRatio'::text) -> 'denominator'::text)) = 'number'::text) THEN (((((((metadata -> 'playback'::text) -> 'sampleAspectRatio'::text) -> 'denominator'::text))::text)::numeric > (0)::numeric) AND ((((((metadata -> 'playback'::text) -> 'sampleAspectRatio'::text) -> 'denominator'::text))::text)::numeric <= ('9007199254740991'::bigint)::numeric) AND (trunc((((((metadata -> 'playback'::text) -> 'sampleAspectRatio'::text) -> 'denominator'::text))::text)::numeric) = (((((metadata -> 'playback'::text) -> 'sampleAspectRatio'::text) -> 'denominator'::text))::text)::numeric))
    ELSE false
END) AND ((jsonb_typeof(((metadata -> 'playback'::text) -> 'frameRate'::text)) = 'object'::text) AND (((metadata -> 'playback'::text) -> 'frameRate'::text) ?& ARRAY['numerator'::text, 'denominator'::text]) AND ((((metadata -> 'playback'::text) -> 'frameRate'::text) - ARRAY['numerator'::text, 'denominator'::text]) = '{}'::jsonb) AND
CASE
    WHEN (jsonb_typeof((((metadata -> 'playback'::text) -> 'frameRate'::text) -> 'numerator'::text)) = 'number'::text) THEN (((((((metadata -> 'playback'::text) -> 'frameRate'::text) -> 'numerator'::text))::text)::numeric > (0)::numeric) AND ((((((metadata -> 'playback'::text) -> 'frameRate'::text) -> 'numerator'::text))::text)::numeric <= ('9007199254740991'::bigint)::numeric) AND (trunc((((((metadata -> 'playback'::text) -> 'frameRate'::text) -> 'numerator'::text))::text)::numeric) = (((((metadata -> 'playback'::text) -> 'frameRate'::text) -> 'numerator'::text))::text)::numeric))
    ELSE false
END AND
CASE
    WHEN (jsonb_typeof((((metadata -> 'playback'::text) -> 'frameRate'::text) -> 'denominator'::text)) = 'number'::text) THEN (((((((metadata -> 'playback'::text) -> 'frameRate'::text) -> 'denominator'::text))::text)::numeric > (0)::numeric) AND ((((((metadata -> 'playback'::text) -> 'frameRate'::text) -> 'denominator'::text))::text)::numeric <= ('9007199254740991'::bigint)::numeric) AND (trunc((((((metadata -> 'playback'::text) -> 'frameRate'::text) -> 'denominator'::text))::text)::numeric) = (((((metadata -> 'playback'::text) -> 'frameRate'::text) -> 'denominator'::text))::text)::numeric))
    ELSE false
END) AND ((((metadata -> 'playback'::text) -> 'pixelFormat'::text) #>> '{}'::text[]) ~ '^[a-z0-9_]{1,32}$'::text) AND ((((metadata -> 'playback'::text) -> 'colorSpace'::text) = 'null'::jsonb) OR ((((metadata -> 'playback'::text) -> 'colorSpace'::text) #>> '{}'::text[]) = ANY (ARRAY['bt709'::text, 'bt470bg'::text, 'smpte170m'::text, 'bt2020nc'::text, 'bt2020c'::text, 'rgb'::text]))) AND ((((metadata -> 'playback'::text) -> 'colorTransfer'::text) = 'null'::jsonb) OR ((((metadata -> 'playback'::text) -> 'colorTransfer'::text) #>> '{}'::text[]) = ANY (ARRAY['bt709'::text, 'smpte170m'::text, 'iec61966-2-1'::text, 'linear'::text, 'smpte2084'::text, 'arib-std-b67'::text]))) AND ((((metadata -> 'playback'::text) -> 'colorPrimaries'::text) = 'null'::jsonb) OR ((((metadata -> 'playback'::text) -> 'colorPrimaries'::text) #>> '{}'::text[]) = ANY (ARRAY['bt709'::text, 'bt470bg'::text, 'smpte170m'::text, 'bt2020'::text]))) AND ((((metadata -> 'playback'::text) -> 'audio'::text) = 'null'::jsonb) OR ((jsonb_typeof(((metadata -> 'playback'::text) -> 'audio'::text)) = 'object'::text) AND (((metadata -> 'playback'::text) -> 'audio'::text) ?& ARRAY['codec'::text, 'channels'::text, 'sampleRate'::text]) AND ((((metadata -> 'playback'::text) -> 'audio'::text) - ARRAY['codec'::text, 'channels'::text, 'sampleRate'::text]) = '{}'::jsonb) AND (((((metadata -> 'playback'::text) -> 'audio'::text) -> 'codec'::text) #>> '{}'::text[]) = ANY (ARRAY['aac'::text, 'pcm'::text, 'opus'::text, 'vorbis'::text])) AND
CASE
    WHEN (jsonb_typeof((((metadata -> 'playback'::text) -> 'audio'::text) -> 'channels'::text)) = 'number'::text) THEN (((((((metadata -> 'playback'::text) -> 'audio'::text) -> 'channels'::text))::text)::numeric > (0)::numeric) AND ((((((metadata -> 'playback'::text) -> 'audio'::text) -> 'channels'::text))::text)::numeric <= ('9007199254740991'::bigint)::numeric) AND (trunc((((((metadata -> 'playback'::text) -> 'audio'::text) -> 'channels'::text))::text)::numeric) = (((((metadata -> 'playback'::text) -> 'audio'::text) -> 'channels'::text))::text)::numeric))
    ELSE false
END AND
CASE
    WHEN (jsonb_typeof((((metadata -> 'playback'::text) -> 'audio'::text) -> 'sampleRate'::text)) = 'number'::text) THEN (((((((metadata -> 'playback'::text) -> 'audio'::text) -> 'sampleRate'::text))::text)::numeric > (0)::numeric) AND ((((((metadata -> 'playback'::text) -> 'audio'::text) -> 'sampleRate'::text))::text)::numeric <= ('9007199254740991'::bigint)::numeric) AND (trunc((((((metadata -> 'playback'::text) -> 'audio'::text) -> 'sampleRate'::text))::text)::numeric) = (((((metadata -> 'playback'::text) -> 'audio'::text) -> 'sampleRate'::text))::text)::numeric))
    ELSE false
END))))), false)))`);
    await queryRunner.query(
      `ALTER TABLE "video_upload_sessions" ADD CONSTRAINT "FK_12e71fec3a0a52c5fafc6adb4ef" FOREIGN KEY ("video_id") REFERENCES "videos"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "video_resource_reservations" ADD CONSTRAINT "FK_41e65da7ac7de9d8421e2834700" FOREIGN KEY ("upload_session_id") REFERENCES "video_upload_sessions"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }
}
