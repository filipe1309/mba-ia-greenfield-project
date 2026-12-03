import {
  createTestDataSource,
  cleanAllTables,
} from './create-test-data-source';
import { DataSource } from 'typeorm';

describe('Disposable database safety', () => {
  const previous = { ...process.env };
  afterEach(() => {
    process.env = { ...previous };
  });
  it.each([
    {
      NODE_ENV: 'development',
      DB_NAME: 'streamtube_test_phase03_preflight_20261129',
      DB_DATABASE: 'streamtube_test_phase03_preflight_20261129',
    },
    { NODE_ENV: 'test', DB_NAME: 'streamtube', DB_DATABASE: 'streamtube' },
    {
      NODE_ENV: 'test',
      DB_NAME: 'streamtube_test_phase03_preflight_20261129',
      DB_DATABASE: 'other_test',
    },
  ])(
    'rejects unsafe connection configuration %j before connecting',
    (environment) => {
      Object.assign(process.env, environment);
      expect(() => createTestDataSource([])).toThrow(
        'Disposable test database',
      );
    },
  );
  it('uses migrations only even if a caller requests synchronize', () => {
    process.env.NODE_ENV = 'test';
    process.env.DB_NAME = process.env.DB_DATABASE =
      'streamtube_test_phase03_preflight_20261129';
    expect(createTestDataSource([]).options.synchronize).toBe(false);
    expect(() => createTestDataSource([], { synchronize: true })).toThrow(
      'synchronize',
    );
  });
  it('refuses cleanup on a principal connection before executing SQL', async () => {
    const query = jest.fn();
    const source = {
      options: { database: 'streamtube' },
      query,
    } as unknown as DataSource;
    await expect(cleanAllTables(source)).rejects.toThrow(
      'Disposable test database',
    );
    expect(query).not.toHaveBeenCalled();
  });
});
