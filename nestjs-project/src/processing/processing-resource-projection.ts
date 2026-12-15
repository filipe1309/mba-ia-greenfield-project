import type { ResourceTarget } from './resource-admission.types';

const GiB = 1024n ** 3n;
const MAX_LEDGER_BYTES = 9_223_372_036_854_775_807n;

type Component =
  | 'fixture'
  | 'input'
  | 'localOutput'
  | 'faststart'
  | 'localJpeg'
  | 'original'
  | 'multipart'
  | 'artifactMultipart'
  | 'remoteOutput'
  | 'remoteJpeg'
  | 'fixtureOverhead'
  | 'scratchOverhead'
  | 'storageOverhead';

export interface ProcessingAllocationGeometry {
  readonly blockBytes: bigint;
  /** Explicit qualified upper bound for directory/object/part metadata and
   * bounded auxiliary growth for this entire role, not a guessed constant. */
  readonly metadataBytes: bigint;
}

export interface ProcessingResourceProjection {
  readonly deviceGroup: string;
  readonly expectedDevice: string;
  readonly budget: 'host' | 'vm';
  readonly initialAvailableBytes: bigint;
  readonly otherGrowthBytes: bigint;
  readonly headroomBytes: bigint;
  readonly projectedBytes: bigint;
  readonly components: Readonly<Partial<Record<Component, bigint>>>;
}

export interface ProcessingProjectionInput {
  readonly inputBytes: bigint;
  /** Explicit caller-supplied planning envelope, NOT a CRF/output bound.
   * Qualification and enforcement by every real sink are separate blockers. */
  readonly outputEnvelopeBytes: bigint;
  readonly jpegCeilingBytes: bigint;
  readonly allocation: {
    readonly fixture: ProcessingAllocationGeometry;
    readonly scratch: ProcessingAllocationGeometry;
    readonly storage: ProcessingAllocationGeometry;
    /** Must match the actual bounded uploader part geometry. */
    readonly multipartPartBytes: bigint;
  };
  /** null explicitly means no fixture copy participates in this projection. */
  readonly fixture: ResourceTarget | null;
  readonly scratch: ResourceTarget;
  readonly storage: ResourceTarget;
}

/** TD-12 deterministic copy arithmetic ONLY. No media estimate, statfs, ledger
 * mutation, reservation acquisition, permit, or claim that capacity is safe.
 * Active revision defers the historical adaptive O(t); CRF23 is not a bound.
 * Keep ALL contingencies absent measured coexistence qualification:
 * scratch I+2O+2J, storage 2I+2O+2J, optional fixture I, PLUS
 * per-file/per-part rounding and explicit bounded metadata for each role.
 * Storage retains input multipart contingency AND artifact parts+finals.
 * Targets belong to ONE guest device namespace; a host/VM backing dependency
 * must be checked independently, never inferred from matching numeric IDs. */
export function projectProcessingResources(
  input: ProcessingProjectionInput,
): readonly ProcessingResourceProjection[] {
  bytes(input.inputBytes, true);
  bytes(input.outputEnvelopeBytes, true);
  bytes(input.jpegCeilingBytes, true);
  if (!input.allocation)
    throw new Error('Explicit allocation geometry required');
  const { fixture, scratch, storage, multipartPartBytes } = input.allocation;
  bytes(multipartPartBytes, true);
  for (const geometry of [fixture, scratch, storage]) {
    if (!geometry) throw new Error('Explicit allocation geometry required');
    bytes(geometry.blockBytes, true);
    bytes(geometry.metadataBytes, true);
  }
  const I = input.inputBytes,
    O = input.outputEnvelopeBytes,
    J = input.jpegCeilingBytes;
  const rounded = (size: bigint, block: bigint) =>
    ((size + block - 1n) / block) * block;
  const parts = (size: bigint) =>
    (size / multipartPartBytes) *
      rounded(multipartPartBytes, storage.blockBytes) +
    (size % multipartPartBytes === 0n
      ? 0n
      : rounded(size % multipartPartBytes, storage.blockBytes));
  const localRounded = (
    sizes: readonly bigint[],
    geometry: ProcessingAllocationGeometry,
  ) =>
    sizes.reduce(
      (sum, size) => sum + rounded(size, geometry.blockBytes),
      geometry.metadataBytes,
    );
  const roles: {
    target: ResourceTarget;
    components: Partial<Record<Component, bigint>>;
  }[] = [];
  if (input.fixture !== null) {
    roles.push({
      target: input.fixture,
      components: {
        fixture: I,
        fixtureOverhead: localRounded([I], fixture) - I,
      },
    });
  }
  roles.push(
    {
      target: input.scratch,
      components: {
        input: input.inputBytes,
        localOutput: input.outputEnvelopeBytes,
        faststart: input.outputEnvelopeBytes,
        localJpeg: 2n * J,
        scratchOverhead:
          localRounded([I, O, O, J, J], scratch) - I - 2n * O - 2n * J,
      },
    },
    {
      target: input.storage,
      components: {
        original: input.inputBytes,
        multipart: input.inputBytes,
        artifactMultipart: O + J,
        remoteOutput: input.outputEnvelopeBytes,
        remoteJpeg: J,
        storageOverhead:
          localRounded([I, O, J], storage) +
          parts(I) +
          parts(O) +
          parts(J) -
          2n * I -
          2n * O -
          2n * J,
      },
    },
  );

  for (const { target } of roles) {
    validateTarget(target);
    for (const { target: peer } of roles) {
      const sameGroup = target.deviceGroup === peer.deviceGroup;
      if (
        sameGroup !== (target.expectedDevice === peer.expectedDevice) ||
        (sameGroup &&
          (target.budget !== peer.budget ||
            target.initialAvailableBytes !== peer.initialAvailableBytes ||
            target.otherGrowthBytes !== peer.otherGrowthBytes)) ||
        (target.name === peer.name && !sameGroup)
      ) {
        throw new Error('Contradictory physical-device budgets');
      }
    }
  }

  const groups = new Map<string, ProcessingResourceProjection>();
  for (const { target, components } of roles) {
    const previous = groups.get(target.deviceGroup);
    const merged = { ...previous?.components, ...components };
    let projectedBytes = 0n;
    for (const value of Object.values(merged)) {
      bytes(value);
      projectedBytes += value;
    }
    bytes(projectedBytes, true);
    groups.set(
      target.deviceGroup,
      Object.freeze({
        deviceGroup: target.deviceGroup,
        expectedDevice: target.expectedDevice,
        budget: target.budget,
        initialAvailableBytes: target.initialAvailableBytes,
        otherGrowthBytes: target.otherGrowthBytes,
        headroomBytes: headroom(target.budget, target.initialAvailableBytes),
        projectedBytes,
        components: Object.freeze(merged),
      }),
    );
  }
  return Object.freeze([...groups.values()]);
}

/** Pure proposed reservation requirement, NOT an acquired reservation.
 * Caller must take the physical-device lock and remeasure F/other ledger rows
 * before using it. Other growth EXCLUDES the current projection and includes
 * retained/unresolved writers (expiry never authorizes release). Materialized
 * credit must be attributable measured allocation for THIS projection/device,
 * not declared size, logical ListParts bytes, or another reservation's files.
 * Reusing an upload reservation requires an atomic ledger transition: never
 * credit its original here while silently retaining/replacing its growth.
 * No physical writer can rely on this helper until pre-write local/remote
 * caps, extend-before-write and cancel/close retention are real. */
export function processingReservationRequirement(
  projection: ProcessingResourceProjection,
  evidence: {
    readonly materializedBytes: bigint;
    readonly otherReservedGrowthBytes: bigint;
  },
): {
  readonly remainingGrowthBytes: bigint;
  readonly requiredAvailableBytes: bigint;
} {
  bytes(projection.projectedBytes, true);
  bytes(projection.initialAvailableBytes, true);
  bytes(projection.otherGrowthBytes);
  bytes(evidence.materializedBytes);
  bytes(evidence.otherReservedGrowthBytes);
  const margin = headroom(projection.budget, projection.initialAvailableBytes);
  if (
    margin !== projection.headroomBytes ||
    evidence.materializedBytes > projection.projectedBytes
  ) {
    throw new Error('Invalid processing projection evidence');
  }
  const remainingGrowthBytes =
    projection.projectedBytes - evidence.materializedBytes;
  const requiredAvailableBytes =
    remainingGrowthBytes +
    evidence.otherReservedGrowthBytes +
    margin +
    projection.otherGrowthBytes;
  bytes(requiredAvailableBytes);
  return Object.freeze({ remainingGrowthBytes, requiredAvailableBytes });
}

function headroom(budget: 'host' | 'vm', initial: bigint): bigint {
  if (budget !== 'host' && budget !== 'vm')
    throw new Error('Explicit capacity budget required');
  const minimum = (budget === 'host' ? 5n : 1n) * GiB;
  const fraction = (initial + 9n) / 10n;
  return fraction > minimum ? fraction : minimum;
}

function validateTarget(target: ResourceTarget): void {
  if (
    !target ||
    !target.name ||
    !target.path ||
    !target.deviceGroup ||
    !target.expectedDevice ||
    !Number.isSafeInteger(target.expectedUid) ||
    target.expectedUid <= 0
  ) {
    throw new Error('Explicit physical-device target required');
  }
  bytes(target.initialAvailableBytes, true);
  bytes(target.otherGrowthBytes);
  headroom(target.budget, target.initialAvailableBytes);
}

function bytes(value: bigint, positive = false): void {
  if (
    typeof value !== 'bigint' ||
    value < (positive ? 1n : 0n) ||
    value > MAX_LEDGER_BYTES
  ) {
    throw new Error('Unrepresentable resource projection');
  }
}
