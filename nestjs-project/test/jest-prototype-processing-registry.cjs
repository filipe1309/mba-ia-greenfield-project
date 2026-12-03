require('dotenv/config');

if (process.env.ALLOW_PROCESSING_REGISTRY_PROTOTYPE !== '1') {
  throw new Error(
    'Processing registry prototype requires ALLOW_PROCESSING_REGISTRY_PROTOTYPE=1; future schema prerequisite, not a production suite',
  );
}

const database = process.env.DB_DATABASE;
if (
  process.env.NODE_ENV !== 'test' ||
  typeof database !== 'string' ||
  !database.startsWith('streamtube_test_') ||
  database !== process.env.DB_NAME
) {
  throw new Error(
    'Disposable test database required with NODE_ENV=test and matching DB_NAME and DB_DATABASE (streamtube_test_ prefix)',
  );
}

module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '../src',
  testRegex:
    '/videos/processing-writer-registry\\.service\\.prototype-test\\.ts$',
  transform: { '^.+\\.(t|j)s$': 'ts-jest' },
  testEnvironment: 'node',
  setupFiles: ['dotenv/config'],
  maxWorkers: 1,
};