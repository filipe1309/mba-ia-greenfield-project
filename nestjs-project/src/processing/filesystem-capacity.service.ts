import { Injectable } from '@nestjs/common';
import { constants } from 'node:fs';
import { access, stat, statfs } from 'node:fs/promises';
import { isAbsolute } from 'node:path';
import type { ResourceTarget } from './resource-admission.types';

@Injectable()
export class FilesystemCapacityService {
  async inspect(
    target: ResourceTarget,
  ): Promise<{ device: string; uid: number; availableBytes: bigint }> {
    if (!isAbsolute(target.path) || process.getuid?.() !== target.expectedUid) {
      throw new Error('Admission path/UID does not match configured preflight');
    }
    // Metadata only: never create directories or write probe/media bytes here.
    // Permissions are preflight evidence, not a guarantee against later EIO.
    await access(target.path, constants.R_OK | constants.W_OK | constants.X_OK);
    const identity = await stat(target.path, { bigint: true });
    const filesystem = await statfs(target.path, { bigint: true });
    if (
      !identity.isDirectory() ||
      identity.dev.toString() !== target.expectedDevice ||
      filesystem.bavail < 0n ||
      filesystem.bsize <= 0n
    ) {
      throw new Error('Filesystem identity/capacity does not match preflight');
    }
    return {
      device: identity.dev.toString(),
      uid: target.expectedUid,
      availableBytes: filesystem.bavail * filesystem.bsize,
    };
  }
}
