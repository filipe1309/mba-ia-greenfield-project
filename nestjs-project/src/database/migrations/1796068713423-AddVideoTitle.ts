import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddVideoTitle1796068713423 implements MigrationInterface {
  name = 'AddVideoTitle1796068713423';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // CLI-generated DDL reviewed: add nullable, backfill legacy rows, then
    // require explicit titles on all future inserts (no database default).
    // No filename was stored historically: use an unmistakable legacy label.
    await queryRunner.query(
      `ALTER TABLE "videos" ADD "title" character varying(255)`,
    );
    await queryRunner.query(
      `UPDATE "videos" SET "title" = 'Untitled legacy video ' || "id"::text WHERE "title" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "videos" ALTER COLUMN "title" SET NOT NULL`,
    );
    // Removed unrelated TypeORM 0.3.28 expiry/index introspection noise.
    await queryRunner.query(
      `ALTER TABLE "videos" ADD CONSTRAINT "CHK_videos_title" CHECK (char_length(title) BETWEEN 1 AND 255 AND title !~ '^[[:space:]]|[[:space:]]$')`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "videos" DROP CONSTRAINT "CHK_videos_title"`,
    );
    await queryRunner.query(`ALTER TABLE "videos" DROP COLUMN "title"`);
  }
}
