import {
  DataSource,
  type DataSourceOptions,
  type MigrationInterface,
} from 'typeorm';
import { PERSISTENCE_ENTITIES } from '../database/persistence-entities';

interface TestDataSourceOptions {
  synchronize?: boolean;
  migrations?: (new () => MigrationInterface)[];
}

export function createTestDataSource(
  entities: NonNullable<DataSourceOptions['entities']>,
  options: TestDataSourceOptions = {},
): DataSource {
  assertDisposableDatabase(process.env.DB_DATABASE);
  if (options.synchronize === true)
    throw new Error('Test synchronize is forbidden; apply migrations');
  const { migrations } = options;
  return new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST ?? 'db',
    port: Number(process.env.DB_PORT ?? 5432),
    username: process.env.DB_USERNAME ?? 'streamtube',
    password: process.env.DB_PASSWORD ?? 'streamtube',
    database: process.env.DB_DATABASE,
    entities: [...PERSISTENCE_ENTITIES, ...Object.values(entities)],
    synchronize: false,
    ...(migrations !== undefined && { migrations, migrationsRun: false }),
  });
}

function assertDisposableDatabase(database: unknown): void {
  if (
    process.env.NODE_ENV !== 'test' ||
    typeof database !== 'string' ||
    !database.startsWith('streamtube_test_') ||
    database !== process.env.DB_DATABASE ||
    database !== process.env.DB_NAME
  ) {
    throw new Error(
      'Disposable test database required with matching DB_NAME and DB_DATABASE',
    );
  }
}

export async function cleanAllTables(dataSource: DataSource): Promise<void> {
  assertDisposableDatabase(
    'database' in dataSource.options ? dataSource.options.database : undefined,
  );
  const [connection] = await dataSource.query<{ database: string }[]>(
    'SELECT current_database() AS database',
  );
  assertDisposableDatabase(connection.database);
  // Tables may be absent while testing a migration down; never cascade parents.
  for (const table of [
    'video_resource_reservations',
    'video_processing_outbox',
    'video_upload_sessions',
    'videos',
  ]) {
    const [exists] = await dataSource.query<{ relation: string | null }[]>(
      'SELECT to_regclass($1)::text AS relation',
      [`public.${table}`],
    );
    if (exists.relation !== null)
      await dataSource.query(`DELETE FROM "${table}"`);
  }
  await dataSource.query('DELETE FROM "refresh_tokens"');
  await dataSource.query('DELETE FROM "verification_tokens"');
  await dataSource.query('DELETE FROM "channels"');
  await dataSource.query('DELETE FROM "users"');
}
