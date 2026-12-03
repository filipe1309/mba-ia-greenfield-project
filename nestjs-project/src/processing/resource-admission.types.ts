export const RESOURCE_TARGETS = Symbol('RESOURCE_TARGETS');

export interface ResourceTarget {
  name: string;
  path: string;
  deviceGroup: string;
  expectedDevice: string;
  expectedUid: number;
  budget: 'host' | 'vm';
  initialAvailableBytes: bigint;
  otherGrowthBytes: bigint;
}

export interface ReservationClaim {
  id: string;
  fence: string;
  deviceGroup: string;
}

export interface UploadBinding {
  videoId: string;
  sessionId: string;
  generation: number;
}

// Trusted in-process reconciler only, NEVER client evidence or expiry alone.
// Snapshot reservation BEFORE observing writer closure/files/remote state; do
// not attach a newer claim to old observations. Every mutation advances fence.
// observedAt is a coarse time sanity/PUT-expiry check, not an ordering token.
export interface QuiescenceProof {
  reservation: Readonly<ReservationClaim>;
  observedAt: Date;
  localWriterClosed: boolean;
  externalWritesStopped: boolean;
  abortConfirmed: boolean;
  partsAbsent: boolean;
  filesReconciled: boolean;
  materializedBytes: bigint;
}
