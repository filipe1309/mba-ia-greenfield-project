import { lstat, mkdir, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import type { ProcessingBinding } from '../videos/processing-binding';
import { ProcessingFenceError } from './processing-job';

/** Exclusive mkdir (NOT recursive) below a preflight-owned canonical root.
 * Continuous same-UID ownership is a deployment prerequisite, not a sandbox.
 * No auto-created root, reuse, chmod of foreign data, recursive cleanup or
 * release on uncertain closure. Even successful attempts retain their files. */
export class WorkerMediaWorkspace {
  async create(workspace: ProcessingBinding['workspace']): Promise<void> {
    if (
      process.getuid?.() !== workspace.uid ||
      join(workspace.root, workspace.cwd.slice(workspace.root.length + 1)) !==
        workspace.cwd
    ) {
      throw new ProcessingFenceError();
    }
    const root = await lstat(workspace.root, { bigint: true });
    if (
      !root.isDirectory() ||
      root.isSymbolicLink() ||
      root.uid !== BigInt(workspace.uid) ||
      root.dev.toString() !== workspace.device ||
      (root.mode & 0o022n) !== 0n ||
      (await realpath(workspace.root)) !== workspace.root
    ) {
      throw new ProcessingFenceError();
    }
    await mkdir(workspace.cwd, { recursive: false, mode: 0o700 });
    const directory = await lstat(workspace.cwd, { bigint: true });
    if (
      !directory.isDirectory() ||
      directory.isSymbolicLink() ||
      directory.uid !== BigInt(workspace.uid) ||
      directory.dev.toString() !== workspace.device ||
      (directory.mode & 0o077n) !== 0n ||
      (await realpath(workspace.cwd)) !== workspace.cwd
    )
      throw new ProcessingFenceError();
  }
}
