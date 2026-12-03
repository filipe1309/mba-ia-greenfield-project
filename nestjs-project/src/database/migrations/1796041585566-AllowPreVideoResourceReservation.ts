import { MigrationInterface, QueryRunner } from 'typeorm';

export class AllowPreVideoResourceReservation1796041585566 implements MigrationInterface {
  name = 'AllowPreVideoResourceReservation1796041585566';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "video_resource_reservations" DROP CONSTRAINT "FK_d8eee2854ea709f29e0c327436d"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_reservation_video_generation"`,
    );
    await queryRunner.query(
      `ALTER TABLE "video_resource_reservations" ALTER COLUMN "video_id" DROP NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_reservation_video_generation" ON "video_resource_reservations" ("video_id", "generation") `,
    );
    await queryRunner.query(
      `ALTER TABLE "video_resource_reservations" ADD CONSTRAINT "CHK_reservation_upload_video" CHECK (upload_session_id IS NULL OR video_id IS NOT NULL)`,
    );
    await queryRunner.query(
      `ALTER TABLE "video_resource_reservations" ADD CONSTRAINT "FK_d8eee2854ea709f29e0c327436d" FOREIGN KEY ("video_id") REFERENCES "videos"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "video_resource_reservations" DROP CONSTRAINT "FK_d8eee2854ea709f29e0c327436d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "video_resource_reservations" DROP CONSTRAINT "CHK_reservation_upload_video"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_reservation_video_generation"`,
    );
    await queryRunner.query(
      `ALTER TABLE "video_resource_reservations" ALTER COLUMN "video_id" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_reservation_video_generation" ON "video_resource_reservations" ("video_id", "generation") `,
    );
    await queryRunner.query(
      `ALTER TABLE "video_resource_reservations" ADD CONSTRAINT "FK_d8eee2854ea709f29e0c327436d" FOREIGN KEY ("video_id") REFERENCES "videos"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }
}
