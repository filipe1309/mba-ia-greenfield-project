import { DataSource } from 'typeorm';
import { User } from '../users/entities/user.entity';
import { Channel } from '../channels/entities/channel.entity';
import { RefreshToken } from '../auth/entities/refresh-token.entity';
import { VerificationToken } from '../auth/entities/verification-token.entity';
import { CreateUsersAndChannels1775687773260 } from './migrations/1775687773260-CreateUsersAndChannels';
import { CreateAuthTokens1777579850478 } from './migrations/1777579850478-CreateAuthTokens';
import { createTestDataSource } from '../test/create-test-data-source';
import { CreateVideoPersistence1796004229596 } from './migrations/1796004229596-CreateVideoPersistence';
import { EnforceVideoMetadataShape1796004899320 } from './migrations/1796004899320-EnforceVideoMetadataShape';
import { RepairVideoPersistenceContract1796039302060 } from './migrations/1796039302060-RepairVideoPersistenceContract';
import { AllowPreVideoResourceReservation1796041585566 } from './migrations/1796041585566-AllowPreVideoResourceReservation';
import { AddVideoTitle1796068713423 } from './migrations/1796068713423-AddVideoTitle';

const MANAGED_TABLES = [
  'video_resource_reservations',
  'video_processing_outbox',
  'video_upload_sessions',
  'videos',
  'users',
  'channels',
  'refresh_tokens',
  'verification_tokens',
];

describe('Database migrations (integration)', () => {
  let dataSource: DataSource;

  beforeAll(async () => {
    dataSource = createTestDataSource(
      [User, Channel, RefreshToken, VerificationToken],
      {
        synchronize: false,
        migrations: [
          CreateUsersAndChannels1775687773260,
          CreateAuthTokens1777579850478,
          CreateVideoPersistence1796004229596,
          EnforceVideoMetadataShape1796004899320,
          RepairVideoPersistenceContract1796039302060,
          AllowPreVideoResourceReservation1796041585566,
          AddVideoTitle1796068713423,
        ],
      },
    );

    await dataSource.initialize();

    // Concurrent CASCADE drops can deadlock on shared foreign-key locks.
    for (const table of [...MANAGED_TABLES, 'migrations']) {
      await dataSource.query(`DROP TABLE IF EXISTS "${table}" CASCADE`);
    }
    // Table removal does not remove the independent PostgreSQL enum type.
    await dataSource.query(
      'DROP TYPE IF EXISTS "verification_tokens_type_enum"',
    );
  });

  afterAll(async () => {
    // The second test undoes the last migration, leaving token tables missing.
    // Re-apply so the shared DB is fully migrated when subsequent suites run.
    if (!dataSource?.isInitialized) return;
    try {
      await dataSource.runMigrations();
    } finally {
      await dataSource.destroy();
    }
  });

  it('should apply all migrations and create all eight tables', async () => {
    const ranMigrations = await dataSource.runMigrations();

    expect(ranMigrations).toHaveLength(7);

    const result = await dataSource.query<{ table_name: string }[]>(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public'
         AND table_name = ANY($1::text[])
       ORDER BY table_name`,
      [MANAGED_TABLES],
    );
    const tableNames = result.map((r) => r.table_name);
    expect(tableNames).toEqual([
      'channels',
      'refresh_tokens',
      'users',
      'verification_tokens',
      'video_processing_outbox',
      'video_resource_reservations',
      'video_upload_sessions',
      'videos',
    ]);
    await assertSchemaEquivalent();
  });

  async function assertSchemaEquivalent(): Promise<void> {
    // log() builds SQL in memory only; never execute its returned queries.
    const diff = await dataSource.driver.createSchemaBuilder().log();
    const queries = diff.upQueries.map((query) => query.query.trim());
    // TypeORM 0.3.28 compares deparsed interval spelling and reverses this
    // catalog index's columns while rebuilding its unchanged expiry default.
    expect(queries).toEqual([
      'DROP INDEX "public"."IDX_upload_status_expiry"',
      `ALTER TABLE "video_upload_sessions" ALTER COLUMN "expires_at" SET DEFAULT (now() + interval '24 hours')`,
      'CREATE INDEX "IDX_upload_status_expiry" ON "video_upload_sessions" ("status", "expires_at")',
    ]);
    const [catalog] = await dataSource.query<
      { columns: string[]; default: string; same_interval: boolean }[]
    >(
      `SELECT ARRAY(SELECT a.attname::text FROM unnest(i.indkey) WITH ORDINALITY AS k(attnum, position) JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=k.attnum ORDER BY k.position) AS columns,
        pg_get_expr(d.adbin,d.adrelid) AS "default", interval '24 hours' = '24:00:00'::interval AS same_interval
       FROM pg_index i JOIN pg_class c ON c.oid=i.indexrelid
       JOIN pg_attribute expiry ON expiry.attrelid=i.indrelid AND expiry.attname='expires_at'
       JOIN pg_attrdef d ON d.adrelid=expiry.attrelid AND d.adnum=expiry.attnum
       WHERE c.relname='IDX_upload_status_expiry'`,
    );
    expect(catalog).toEqual({
      columns: ['status', 'expires_at'],
      default: "(now() + '24:00:00'::interval)",
      same_interval: true,
    });
  }

  it('should revert only video persistence and preserve inherited rows/schema', async () => {
    await dataSource.query(
      "INSERT INTO users(email,password) VALUES('migration-preserved@example.com','hashed')",
    );
    await dataSource.undoLastMigration();
    await dataSource.undoLastMigration();
    const [priorNullability] = await dataSource.query<
      { is_nullable: string }[]
    >(
      "SELECT is_nullable FROM information_schema.columns WHERE table_name='video_resource_reservations' AND column_name='video_id'",
    );
    expect(priorNullability.is_nullable).toBe('NO');
    await dataSource.undoLastMigration();
    // The additive repair restores the exact preceding shape and index too.
    const [prior] = await dataSource.query<{ name: string }[]>(
      "SELECT conname AS name FROM pg_constraint WHERE conrelid='videos'::regclass AND conname='CHK_videos_metadata_shape'",
    );
    expect(prior.name).toBe('CHK_videos_metadata_shape');
    const [priorIndex] = await dataSource.query<{ definition: string }[]>(
      `SELECT pg_get_indexdef('"IDX_upload_status_expiry"'::regclass) AS definition`,
    );
    expect(priorIndex.definition).toBe(
      'CREATE INDEX "IDX_upload_status_expiry" ON public.video_upload_sessions USING btree (status, expires_at)',
    );
    await dataSource.undoLastMigration();
    const runner = dataSource.createQueryRunner();
    try {
      const sessions = await runner.getTable('video_upload_sessions');
      // getTable() aggregates attributes without index ordinality in 0.3.28.
      // Assert the real access-path order from PostgreSQL, not that artifact.
      const [index] = await dataSource.query<{ definition: string }[]>(
        `SELECT pg_get_indexdef('"IDX_upload_status_expiry"'::regclass) AS definition`,
      );
      expect(index.definition).toBe(
        'CREATE INDEX "IDX_upload_status_expiry" ON public.video_upload_sessions USING btree (status, expires_at)',
      );
      const [expiry] = await dataSource.query<{ expression: string }[]>(
        `SELECT pg_get_expr(d.adbin,d.adrelid) AS expression FROM pg_attrdef d JOIN pg_attribute a ON a.attrelid=d.adrelid AND a.attnum=d.adnum WHERE a.attrelid='video_upload_sessions'::regclass AND a.attname='expires_at'`,
      );
      expect(expiry.expression).toBe("(now() + '24:00:00'::interval)");
      expect(sessions?.checks.map((check) => check.name)).toContain(
        'CHK_upload_deadline',
      );
      const videos = await runner.getTable('videos');
      expect(videos?.checks.map((check) => check.name)).not.toContain(
        'CHK_videos_metadata_shape',
      );
    } finally {
      await runner.release();
    }
    await dataSource.undoLastMigration();

    const result = await dataSource.query<{ table_name: string }[]>(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public'
         AND table_name = ANY($1::text[])`,
      [
        [
          'videos',
          'video_upload_sessions',
          'video_processing_outbox',
          'video_resource_reservations',
        ],
      ],
    );
    expect(result).toHaveLength(0);
    const users = await dataSource.query<{ email: string }[]>(
      "SELECT email FROM users WHERE email='migration-preserved@example.com'",
    );
    expect(users).toHaveLength(1);
    const indexes = await dataSource.query<{ indexname: string }[]>(
      "SELECT indexname FROM pg_indexes WHERE schemaname='public' AND (indexname LIKE 'IDX_videos_%' OR indexname LIKE 'IDX_upload_%' OR indexname LIKE 'IDX_outbox_%' OR indexname LIKE 'IDX_reservation_%')",
    );
    expect(indexes).toHaveLength(0);
    const types = await dataSource.query<{ typname: string }[]>(
      "SELECT typname FROM pg_type WHERE typname LIKE 'video%enum'",
    );
    expect(types).toHaveLength(0);
  });

  it('should reapply reverted migrations and leave no pending migrations', async () => {
    expect(await dataSource.runMigrations()).toHaveLength(5);
    expect(await dataSource.runMigrations()).toHaveLength(0);
    await assertSchemaEquivalent();
  });

  it('backfills pre-title rows without changing their identities, size or status and reapplies safely', async () => {
    await dataSource.undoLastMigration();
    try {
      const [user] = await dataSource.query<{ id: string }[]>(
        "SELECT id FROM users WHERE email='migration-preserved@example.com'",
      );
      const [channel] = await dataSource.query<{ id: string }[]>(
        "INSERT INTO channels(name,nickname,user_id) VALUES('Legacy','legacy-title-migration',$1) RETURNING id",
        [user.id],
      );
      const [video] = await dataSource.query<{ id: string }[]>(
        "INSERT INTO videos(channel_id,original_key,original_size) VALUES($1,'legacy-title-migration',3) RETURNING id",
        [channel.id],
      );
      expect(await dataSource.runMigrations()).toHaveLength(1);
      const [row] = await dataSource.query<
        { id: string; title: string; original_size: string; status: string }[]
      >('SELECT id,title,original_size,status FROM videos WHERE id=$1', [
        video.id,
      ]);
      expect(row).toEqual({
        id: video.id,
        title: `Untitled legacy video ${video.id}`,
        original_size: '3',
        status: 'draft',
      });
      await assertSchemaEquivalent();
    } finally {
      await dataSource.runMigrations();
      await dataSource.query(
        "DELETE FROM videos WHERE original_key='legacy-title-migration'",
      );
      await dataSource.query(
        "DELETE FROM channels WHERE nickname='legacy-title-migration'",
      );
    }
  });
});
