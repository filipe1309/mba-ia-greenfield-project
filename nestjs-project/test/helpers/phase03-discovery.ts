import { resolve } from 'node:path';

export function verifyDiscoveredTests(
  output: string,
  expected: readonly string[] = [],
): string[] {
  const discovered: unknown = JSON.parse(output);
  if (
    !Array.isArray(discovered) ||
    !discovered.every((entry): entry is string => typeof entry === 'string') ||
    discovered.length === 0
  ) {
    throw new Error(
      'Suite discovery must return a non-empty list of test paths',
    );
  }
  const paths = new Set(discovered.map((path) => resolve(path)));
  for (const path of expected) {
    if (!paths.has(resolve(path))) {
      throw new Error(`Expected test not discovered: ${path}`);
    }
  }
  return discovered;
}
