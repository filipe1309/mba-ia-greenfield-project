import { constants } from 'node:fs';
import { access, readFile, realpath, stat, statfs } from 'node:fs/promises';
import { isAbsolute } from 'node:path';
import type { ResourceTarget } from '../processing/resource-admission.types';

// Explicit local measurement adapter, not inferred from STORAGE_ENDPOINT.
// The deployment operator must attach the SAME existing filesystem as MinIO.
// Remote S3 requires its own trusted capacity adapter; overlay is not one.
export async function uploadCapacityTargets(): Promise<ResourceTarget[]> {
  const path = process.env.VIDEO_STORAGE_CAPACITY_PATH;
  const growth = process.env.VIDEO_STORAGE_OTHER_GROWTH_BYTES;
  if (
    !path ||
    !isAbsolute(path) ||
    path === '/' ||
    !growth ||
    !/^\d+$/.test(growth) ||
    process.getuid?.() !== 1000
  )
    throw new Error(
      'Explicit storage capacity mount, UID1000 and growth budget required',
    );
  if ((await realpath(path)) !== path)
    throw new Error('Capacity mount cannot be a symlink');
  const mounts = await readFile('/proc/self/mountinfo', 'utf8');
  if (
    !mounts
      .split('\n')
      .some(
        (line) => line.split(' ')[4] === path && !line.includes(' - overlay '),
      )
  )
    throw new Error(
      'Storage capacity path must be an explicitly attached mount',
    );
  await access(path, constants.R_OK | constants.W_OK | constants.X_OK);
  const identity = await stat(path, { bigint: true });
  const filesystem = await statfs(path, { bigint: true });
  const f0 = filesystem.bavail * filesystem.bsize;
  if (!identity.isDirectory() || f0 <= 0n)
    throw new Error('Storage capacity preflight failed');
  return [
    {
      name: 'storage',
      path,
      deviceGroup: `si0341-device-${identity.dev}`,
      expectedDevice: String(identity.dev),
      expectedUid: 1000,
      budget: 'host',
      initialAvailableBytes: f0,
      otherGrowthBytes: BigInt(growth),
    },
  ];
}
