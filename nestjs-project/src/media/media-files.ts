import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, open, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import {
  checkInspection,
  type MediaInspectionContext,
} from './media-inspection';
import {
  fileIdentity,
  sameFileIdentity,
  type MediaFileEvidence,
} from './media-file-evidence';

const localNames = new Set([
  'input.media',
  'playback.mp4',
  'thumbnail.jpg',
  'thumbnail-fallback.jpg',
]);
function invalid(): never {
  throw new Error('Invalid media artifact');
}

/** Walk top-level boxes without buffering the video. A finalized local MP4
 * must contain ftyp/moov/mdat and a complete nonfragmented layout. */
export async function inspectMp4Layout(
  size: bigint,
  read: (offset: bigint, length: number) => Promise<Buffer>,
  context: MediaInspectionContext,
): Promise<boolean> {
  let offset = 0n,
    moov: bigint | undefined,
    mdat: bigint | undefined;
  let ftyp = false;
  for (let count = 0; offset < size && count < 100_000; count++) {
    await checkInspection(context);
    const header = await read(offset, 16);
    await checkInspection(context);
    if (header.length < 8) return false;
    const type = header.toString('ascii', 4, 8);
    let length = BigInt(header.readUInt32BE(0));
    let headerSize = 8n;
    if (length === 1n) {
      if (header.length < 16) return false;
      length = header.readBigUInt64BE(8);
      headerSize = 16n;
    } else if (length === 0n) length = size - offset;
    if (length < headerSize || offset + length > size || type === 'moof')
      return false;
    if (type === 'ftyp') {
      if (offset !== 0n || length < 16n) return false;
      ftyp = true;
    }
    if (type === 'moov') {
      if (moov !== undefined || length <= headerSize) return false;
      moov = offset;
    }
    if (type === 'mdat') {
      if (length <= headerSize) return false;
      mdat ??= offset;
    }
    offset += length;
  }
  return (
    offset === size &&
    ftyp &&
    moov !== undefined &&
    mdat !== undefined &&
    moov < mdat
  );
}

export function inspectJpeg(bytes: Buffer): { width: number; height: number } {
  if (
    bytes.length < 4 ||
    bytes.length > 2_097_152 ||
    bytes.readUInt16BE(0) !== 0xffd8 ||
    bytes.readUInt16BE(bytes.length - 2) !== 0xffd9
  )
    invalid();
  let position = 2;
  let dimensions: { width: number; height: number } | undefined;
  let components: number[] = [];
  let scans = 0;
  let inScan = false;
  let scanBytes = 0;
  // Structural validation only; the separate full FFmpeg decode is mandatory.
  while (position < bytes.length) {
    if (inScan && bytes[position] !== 0xff) {
      position++;
      scanBytes++;
      continue;
    }
    if (bytes[position++] !== 0xff) invalid();
    while (bytes[position] === 0xff) position++;
    const marker = bytes[position++];
    if (marker === undefined) invalid();
    if (inScan && marker === 0) {
      scanBytes++;
      continue;
    }
    if (inScan && marker >= 0xd0 && marker <= 0xd7) continue;
    if (inScan) {
      if (!scanBytes) invalid();
      inScan = false;
    }
    if (marker === 0xd9) {
      if (!dimensions || scans === 0 || position !== bytes.length) invalid();
      return dimensions;
    }
    if (
      marker === 0 ||
      marker === 0xd8 ||
      marker === 1 ||
      (marker >= 0xd0 && marker <= 0xd7)
    )
      invalid();
    if (position + 2 > bytes.length) invalid();
    const length = bytes.readUInt16BE(position);
    if (length < 2 || position + length > bytes.length) invalid();
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      if (dimensions || length < 8 || bytes[position + 2] !== 8) invalid();
      const height = bytes.readUInt16BE(position + 3),
        width = bytes.readUInt16BE(position + 5);
      if (!width || !height || width > 640 || height > 360) invalid();
      const count = bytes[position + 7];
      if (!count || count > 4 || length !== 8 + 3 * count) invalid();
      components = Array.from(
        { length: count },
        (_, i) => bytes[position + 8 + 3 * i],
      );
      if (new Set(components).size !== count) invalid();
      dimensions = { width, height };
    } else if (marker === 0xda) {
      const count = bytes[position + 2];
      if (
        !dimensions ||
        !count ||
        count > components.length ||
        length !== 6 + 2 * count
      )
        invalid();
      const selected = Array.from(
        { length: count },
        (_, i) => bytes[position + 3 + 2 * i],
      );
      if (
        new Set(selected).size !== count ||
        selected.some((id) => !components.includes(id))
      )
        invalid();
      scans++;
      scanBytes = 0;
      inScan = true;
    } else if (
      marker >= 0xc0 &&
      marker <= 0xcf &&
      ![0xc4, 0xcc].includes(marker)
    ) {
      invalid();
    }
    position += length;
  }
  return invalid();
}

function vint(
  bytes: Buffer,
  offset: number,
  identifier: boolean,
): { value: number; length: number } {
  const first = bytes[offset];
  if (!first) invalid();
  let mask = 0x80,
    length = 1;
  while (!(first & mask)) {
    mask >>= 1;
    length++;
  }
  if (length > (identifier ? 4 : 8) || offset + length > bytes.length)
    invalid();
  let value = identifier ? first : first & (mask - 1);
  for (let i = 1; i < length; i++) value = value * 256 + bytes[offset + i];
  if (!Number.isSafeInteger(value)) invalid();
  return { value, length };
}
export function inspectEbmlContainer(bytes: Buffer): 'matroska' | 'webm' {
  if (bytes.length < 5 || bytes.readUInt32BE(0) !== 0x1a45dfa3) invalid();
  const size = vint(bytes, 4, false);
  const end = 4 + size.length + size.value;
  if (end > bytes.length) invalid();
  let position = 4 + size.length;
  let found: 'matroska' | 'webm' | undefined;
  while (position < end) {
    const id = vint(bytes, position, true);
    position += id.length;
    const length = vint(bytes, position, false);
    position += length.length;
    if (position + length.value > end) invalid();
    if (id.value === 0x4282) {
      const docType = bytes.toString(
        'ascii',
        position,
        position + length.value,
      );
      if (found || (docType !== 'matroska' && docType !== 'webm')) invalid();
      found = docType;
    }
    position += length.value;
  }
  return found ?? invalid();
}

/** Private exclusive directory is provided by future admission/orchestration.
 * This adapter neither creates directories nor deletes anything. No original,
 * remote key, winning artifact or arbitrary path can be passed as a filename. */
export class LocalMediaFiles {
  /** Trusted exclusive ownership MUST span producer close, all probes/decodes,
   * these snapshots and uploader capture. Not a concurrent same-UID sandbox.
   * One <=1MiB buffer and owned handle; never race pending I/O/close against a
   * timer. Blocked syscalls retain ownership until an external watchdog acts. */
  async identityHash(
    cwd: string,
    name: string,
    context: MediaInspectionContext,
  ): Promise<MediaFileEvidence> {
    if (!localNames.has(name)) invalid();
    await checkInspection(context);
    const path = join(cwd, name);
    const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      await checkInspection(context);
      const before = fileIdentity(await handle.stat({ bigint: true }));
      await checkInspection(context);
      const namedBefore = fileIdentity(await lstat(path, { bigint: true }));
      await checkInspection(context);
      if (!sameFileIdentity(before, namedBefore) || before.size <= 0n)
        invalid();
      const hash = createHash('sha256');
      const buffer = Buffer.alloc(
        Number(before.size < 1_048_576n ? before.size : 1_048_576n),
      );
      let offset = 0;
      while (BigInt(offset) < before.size) {
        await checkInspection(context);
        const length = Math.min(buffer.length, Number(before.size) - offset);
        const { bytesRead } = await handle.read(buffer, 0, length, offset);
        await checkInspection(context);
        if (
          !Number.isSafeInteger(bytesRead) ||
          bytesRead <= 0 ||
          bytesRead > length
        )
          invalid();
        hash.update(buffer.subarray(0, bytesRead));
        offset += bytesRead;
      }
      const after = fileIdentity(await handle.stat({ bigint: true }));
      await checkInspection(context);
      const namedAfter = fileIdentity(await lstat(path, { bigint: true }));
      await checkInspection(context);
      if (
        !sameFileIdentity(before, after) ||
        !sameFileIdentity(before, namedAfter)
      )
        invalid();
      return Object.freeze({ identity: before, sha256: hash.digest('hex') });
    } finally {
      await handle.close();
      await checkInspection(context);
    }
  }
  async assertWorkspace(
    cwd: string,
    context: MediaInspectionContext,
  ): Promise<void> {
    await checkInspection(context);
    const info = await lstat(cwd);
    await checkInspection(context);
    const resolved = await realpath(cwd);
    await checkInspection(context);
    if (
      !info.isDirectory() ||
      info.isSymbolicLink() ||
      resolved !== cwd ||
      (info.mode & 0o077) !== 0 ||
      info.uid !== process.getuid?.()
    )
      invalid();
    const source = await lstat(join(cwd, 'input.media'));
    await checkInspection(context);
    if (
      !source.isFile() ||
      source.isSymbolicLink() ||
      source.nlink !== 1 ||
      source.size <= 0
    )
      invalid();
    for (const name of [
      'playback.mp4',
      'thumbnail.jpg',
      'thumbnail-fallback.jpg',
    ]) {
      await checkInspection(context);
      try {
        await lstat(join(cwd, name));
      } catch (error) {
        await checkInspection(context);
        if (isMissing(error)) continue;
        throw error;
      }
      await checkInspection(context);
      invalid();
    }
  }
  async size(path: string, context: MediaInspectionContext): Promise<bigint> {
    await checkInspection(context);
    const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      await checkInspection(context);
      const stat = await handle.stat({ bigint: true });
      await checkInspection(context);
      if (!stat.isFile() || stat.nlink !== 1n) invalid();
      return stat.size;
    } finally {
      await handle.close();
      await checkInspection(context);
    }
  }
  async container(
    cwd: string,
    context: MediaInspectionContext,
  ): Promise<'matroska' | 'webm' | undefined> {
    const bytes = await this.read(cwd, 'input.media', 0n, 65_536, context);
    await checkInspection(context);
    return bytes.length >= 4 && bytes.readUInt32BE(0) === 0x1a45dfa3
      ? inspectEbmlContainer(bytes)
      : undefined;
  }
  async faststart(
    cwd: string,
    context: MediaInspectionContext,
  ): Promise<boolean> {
    const size = await this.size(join(cwd, 'playback.mp4'), context);
    return await inspectMp4Layout(
      size,
      async (offset, length) =>
        await this.read(cwd, 'playback.mp4', offset, length, context),
      context,
    );
  }
  async jpegDimensions(
    cwd: string,
    name: string,
    context: MediaInspectionContext,
  ): Promise<{ width: number; height: number }> {
    const size = await this.size(join(cwd, name), context);
    if (size <= 0n || size > 2_097_152n) invalid();
    const bytes = await this.read(cwd, name, 0n, Number(size), context);
    await checkInspection(context);
    return inspectJpeg(bytes);
  }
  private async read(
    cwd: string,
    name: string,
    offset: bigint,
    length: number,
    context: MediaInspectionContext,
  ): Promise<Buffer> {
    if (
      !localNames.has(name) ||
      offset < 0n ||
      !Number.isSafeInteger(length) ||
      length <= 0 ||
      length > 2_097_152 ||
      offset + BigInt(length) > BigInt(Number.MAX_SAFE_INTEGER)
    )
      invalid();
    await checkInspection(context);
    const handle = await open(
      join(cwd, name),
      constants.O_RDONLY | constants.O_NOFOLLOW,
    );
    try {
      await checkInspection(context);
      const stat = await handle.stat();
      await checkInspection(context);
      if (!stat.isFile() || stat.nlink !== 1) invalid();
      const bytes = Buffer.alloc(length);
      let total = 0;
      while (total < length) {
        await checkInspection(context);
        const { bytesRead } = await handle.read(
          bytes,
          total,
          length - total,
          Number(offset) + total,
        );
        await checkInspection(context);
        if (bytesRead === 0) break;
        total += bytesRead;
      }
      return bytes.subarray(0, total);
    } finally {
      await handle.close();
      await checkInspection(context);
    }
  }
}
export function isMissing(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}
