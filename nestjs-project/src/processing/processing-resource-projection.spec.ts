import {
  projectProcessingResources,
  processingReservationRequirement,
} from './processing-resource-projection';
import type { ResourceTarget } from './resource-admission.types';

const GiB = 1_073_741_824n;
const jpeg = 2_097_152n;
const target = (name: string, group = name): ResourceTarget => ({
  name,
  path: `/${name}`,
  deviceGroup: group,
  expectedDevice: group,
  expectedUid: 1000,
  budget: 'host',
  initialAvailableBytes: 100n * GiB,
  otherGrowthBytes: GiB,
});
const input = () => ({
  inputBytes: 10_000_000_000n,
  // Supplied envelope, deliberately larger than I. NOT derived from CRF.
  outputEnvelopeBytes: 30_000_000_000n,
  jpegCeilingBytes: jpeg,
  // Explicit test geometry only, NOT production filesystem qualification.
  allocation: {
    fixture: { blockBytes: 1n, metadataBytes: 1n },
    scratch: { blockBytes: 1n, metadataBytes: 1n },
    storage: { blockBytes: 1n, metadataBytes: 1n },
    multipartPartBytes: 67_108_864n,
  },
  fixture: target('fixture'),
  scratch: target('scratch'),
  storage: target('storage'),
});

describe('processing resource projection (pure, not admission)', () => {
  it('should retain input, both output copies, faststart, multipart and both JPEGs', () => {
    const groups = projectProcessingResources(input());

    expect(
      groups.map((group) => [group.deviceGroup, group.projectedBytes]),
    ).toEqual([
      ['fixture', 10_000_000_001n],
      ['scratch', 70_004_194_305n],
      ['storage', 80_004_194_305n],
    ]);
    expect(groups[1].components).toEqual({
      input: 10_000_000_000n,
      localOutput: 30_000_000_000n,
      faststart: 30_000_000_000n,
      localJpeg: 2n * jpeg,
      scratchOverhead: 1n,
    });
    expect(groups[2].components).toEqual({
      original: 10_000_000_000n,
      multipart: 10_000_000_000n,
      artifactMultipart: 30_000_000_000n + jpeg,
      remoteOutput: 30_000_000_000n,
      remoteJpeg: jpeg,
      storageOverhead: 1n,
    });
  });

  it('should merge physical aliases without multiplying F0, services or headroom', () => {
    const groups = projectProcessingResources({
      ...input(),
      fixture: target('fixture', 'shared'),
      scratch: target('scratch', 'shared'),
      storage: target('storage', 'shared'),
    });

    expect(groups).toHaveLength(1);
    expect(groups[0].projectedBytes).toBe(160_008_388_611n);
    expect(groups[0].headroomBytes).toBe(10n * GiB);
    expect(groups[0].otherGrowthBytes).toBe(GiB);
  });

  it('should omit only an explicitly absent fixture, not the retained original', () => {
    const groups = projectProcessingResources({ ...input(), fixture: null });

    expect(groups.map((group) => group.deviceGroup)).toEqual([
      'scratch',
      'storage',
    ]);
    expect(groups[1].components.original).toBe(10_000_000_000n);
  });

  it('should round fractional headroom up and apply the VM floor separately', () => {
    const groups = projectProcessingResources({
      ...input(),
      fixture: null,
      scratch: { ...target('scratch'), initialAvailableBytes: 50n * GiB + 1n },
      storage: {
        ...target('storage'),
        budget: 'vm',
        initialAvailableBytes: 1n,
      },
    });

    expect(groups[0].headroomBytes).toBe(5n * GiB + 1n);
    expect(groups[1].headroomBytes).toBe(GiB);
  });

  it('should reject contradictory physical aliases, not choose the cheaper budget', () => {
    const scratch = target('scratch', 'same');
    for (const storage of [
      { ...target('storage', 'same'), budget: 'vm' as const },
      { ...target('storage', 'same'), otherGrowthBytes: 0n },
      { ...target('storage', 'same'), initialAvailableBytes: 1n },
      { ...target('storage', 'same'), expectedDevice: 'other' },
      { ...target('storage', 'different'), expectedDevice: 'same' },
    ]) {
      expect(() =>
        projectProcessingResources({ ...input(), scratch, storage }),
      ).toThrow();
    }
  });

  it('should reject missing/zero envelopes and unrepresentable ledger projections', () => {
    for (const outputEnvelopeBytes of [0n, -1n, 9_223_372_036_854_775_807n]) {
      expect(() =>
        projectProcessingResources({ ...input(), outputEnvelopeBytes }),
      ).toThrow();
    }
    expect(() =>
      projectProcessingResources({ ...input(), inputBytes: 0n }),
    ).toThrow();
  });

  it('should round each coexisting file and multipart part and add explicit bounded metadata per role', () => {
    const groups = projectProcessingResources({
      ...input(),
      inputBytes: 5n,
      outputEnvelopeBytes: 9n,
      jpegCeilingBytes: 3n,
      allocation: {
        fixture: { blockBytes: 4n, metadataBytes: 7n },
        scratch: { blockBytes: 4n, metadataBytes: 11n },
        storage: { blockBytes: 4n, metadataBytes: 13n },
        multipartPartBytes: 5n,
      },
    });
    // fixture:8+7; scratch:8+12+12+4+4+11;
    // storage:original8+input-parts8+output12+JPEG4+output-parts12+JPEG-parts4+13.
    expect(groups.map((group) => group.projectedBytes)).toEqual([
      15n,
      51n,
      61n,
    ]);
    expect(groups[2].components.artifactMultipart).toBe(12n);
  });

  it('should reject absent allocation geometry and unbounded metadata instead of guessing', () => {
    for (const allocation of [
      undefined,
      { ...input().allocation, scratch: { blockBytes: 0n, metadataBytes: 1n } },
      { ...input().allocation, storage: { blockBytes: 1n, metadataBytes: 0n } },
      { ...input().allocation, multipartPartBytes: 0n },
    ]) {
      expect(() =>
        projectProcessingResources({
          ...input(),
          allocation: allocation as ReturnType<typeof input>['allocation'],
        }),
      ).toThrow();
    }
  });

  it('should credit measured materialization once, without recharging existing files', () => {
    const [group] = projectProcessingResources({ ...input(), fixture: null });
    const requirement = processingReservationRequirement(group, {
      materializedBytes: 10_000_000_000n,
      otherReservedGrowthBytes: 123n,
    });

    expect(requirement.remainingGrowthBytes).toBe(60_004_194_305n);
    expect(requirement.requiredAvailableBytes).toBe(71_815_354_492n);
    // Calculation only: no available-space comparison creates a permit.
    expect(requirement).not.toHaveProperty('admitted');
  });

  it('should reject negative evidence, excess credit and overflow, without clamping', () => {
    const [group] = projectProcessingResources(input());
    for (const evidence of [
      { materializedBytes: -1n, otherReservedGrowthBytes: 0n },
      {
        materializedBytes: group.projectedBytes + 1n,
        otherReservedGrowthBytes: 0n,
      },
      { materializedBytes: 0n, otherReservedGrowthBytes: -1n },
      {
        materializedBytes: 0n,
        otherReservedGrowthBytes: 9_223_372_036_854_775_807n,
      },
    ]) {
      expect(() => processingReservationRequirement(group, evidence)).toThrow();
    }
  });
});
