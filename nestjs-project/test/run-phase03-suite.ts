import { spawnSync } from 'node:child_process';
import { verifyDiscoveredTests } from './helpers/phase03-discovery';

const configs: Record<string, string | undefined> = {
  source: undefined,
  media: 'test/jest-phase03-media.json',
  browser: 'test/jest-phase03-browser.json',
  load: 'test/jest-phase03-load.json',
};

function main(): void {
  const [suite, ...options] = process.argv.slice(2);
  if (!suite || !Object.hasOwn(configs, suite)) {
    throw new Error('Choose source, media, browser or load');
  }
  if (suite === 'load' && process.env.PHASE03_RUN_10GB !== '1') {
    throw new Error('Heavy suite requires explicit PHASE03_RUN_10GB=1');
  }
  const expected: string[] = [];
  let listOnly = false;
  for (let index = 0; index < options.length; index++) {
    if (options[index] === '--list-only') {
      listOnly = true;
    } else if (options[index] === '--expect' && options[index + 1]) {
      expected.push(options[++index]);
    } else {
      throw new Error(`Unsupported suite option: ${options[index]}`);
    }
  }
  const config = configs[suite];
  const args = config ? ['--config', config] : [];
  const jest = require.resolve('jest/bin/jest');
  const discovery = spawnSync(
    process.execPath,
    [jest, ...args, '--runInBand', '--listTests', '--json'],
    { encoding: 'utf8', maxBuffer: 4 * 1_048_576 },
  );
  if (discovery.error) throw discovery.error;
  if (discovery.status !== 0) {
    process.stderr.write(discovery.stderr);
    throw new Error('Jest discovery failed');
  }
  const tests = verifyDiscoveredTests(discovery.stdout, expected);
  process.stdout.write(
    `Discovered ${tests.length} tests:\n${tests.join('\n')}\n`,
  );
  if (listOnly) return;
  const execution = spawnSync(
    process.execPath,
    [jest, ...args, '--runInBand'],
    {
      stdio: 'inherit',
    },
  );
  if (execution.error) throw execution.error;
  process.exitCode = execution.status ?? 1;
}

try {
  main();
} catch (error: unknown) {
  process.stderr.write(
    `${error instanceof Error ? error.message : 'Suite failed'}\n`,
  );
  process.exitCode = 1;
}
