import type { BigIntStats } from 'node:fs';

export interface MediaFileIdentity {
  readonly dev: bigint;
  readonly ino: bigint;
  readonly size: bigint;
  readonly mtimeNs: bigint;
  readonly ctimeNs: bigint;
}

/** Local bytes, not remote checksums or a physical admission capability. */
export interface MediaFileEvidence {
  readonly identity: MediaFileIdentity;
  /** SHA256 hex; uploader receipts use base64 and must be explicitly converted. */
  readonly sha256: string;
}

export function fileIdentity(info: BigIntStats): MediaFileIdentity {
  if (
    !info.isFile() ||
    info.nlink !== 1n ||
    info.uid !== BigInt(process.getuid!()) ||
    (info.mode & 0o077n) !== 0n ||
    info.size < 0n ||
    info.size > BigInt(Number.MAX_SAFE_INTEGER)
  ) {
    throw new Error('Invalid media file identity');
  }
  return Object.freeze({
    dev: info.dev,
    ino: info.ino,
    size: info.size,
    mtimeNs: info.mtimeNs,
    ctimeNs: info.ctimeNs,
  });
}

export function sameFileIdentity(
  left: MediaFileIdentity,
  right: MediaFileIdentity,
): boolean {
  return (['dev', 'ino', 'size', 'mtimeNs', 'ctimeNs'] as const).every(
    (key) => typeof left[key] === 'bigint' && left[key] === right[key],
  );
}

export function assertSameFileEvidence(
  left: MediaFileEvidence,
  right: MediaFileEvidence,
): void {
  if (
    !sameFileIdentity(left.identity, right.identity) ||
    !/^[a-f0-9]{64}$/.test(left.sha256) ||
    left.sha256 !== right.sha256
  )
    throw new Error('Media file evidence changed');
}
