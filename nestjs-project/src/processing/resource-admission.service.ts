import { Inject, Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { DomainException } from '../common/exceptions/domain.exception';
import { FilesystemCapacityService } from './filesystem-capacity.service';
import {
  RESOURCE_TARGETS,
  type ResourceTarget,
  type ReservationClaim,
  type UploadBinding,
  type QuiescenceProof,
} from './resource-admission.types';

const MiB = 1024n ** 2n;
const GiB = 1024n ** 3n;
const MAX_BIGINT = 9223372036854775807n;

export class StorageUnavailableException extends DomainException {
  constructor() {
    super(
      'STORAGE_UNAVAILABLE',
      503,
      'Storage capacity is temporarily unavailable',
    );
  }
}

export class ReservationConflictException extends DomainException {
  constructor() {
    super(
      'RESOURCE_RESERVATION_CONFLICT',
      409,
      'Reservation claim or writer evidence is stale',
    );
  }
}

interface LedgerRow {
  id: string;
  fence: string;
  device_group: string;
  video_id: string | null;
  upload_session_id: string | null;
  generation: number;
  writer_state: string;
  projected_bytes: string;
  materialized_bytes: string;
  last_signed_put_expires_at: Date | null;
  lease_until: Date | null;
  updated_at: Date;
}

@Injectable()
export class ResourceAdmissionService {
  constructor(
    private readonly db: DataSource,
    private readonly capacity: FilesystemCapacityService,
    @Inject(RESOURCE_TARGETS) private readonly targets: ResourceTarget[],
  ) {
    if (targets.length === 0)
      throw new Error('Explicit resource preflight targets required');
    const names = new Set<string>();
    for (const target of targets) {
      if (
        !target.name ||
        !target.deviceGroup ||
        !target.expectedDevice ||
        !Number.isSafeInteger(target.expectedUid) ||
        target.expectedUid <= 0 ||
        target.initialAvailableBytes <= 0n ||
        target.otherGrowthBytes < 0n ||
        names.has(target.name)
      ) {
        throw new Error('Invalid resource preflight configuration');
      }
      names.add(target.name);
      for (const peer of targets) {
        // IDs here are from ONE guest namespace, never compared to host IDs.
        if (
          (peer.deviceGroup === target.deviceGroup) !==
            (peer.expectedDevice === target.expectedDevice) ||
          (peer.deviceGroup === target.deviceGroup &&
            (peer.budget !== target.budget ||
              peer.initialAvailableBytes !== target.initialAvailableBytes ||
              peer.otherGrowthBytes !== target.otherGrowthBytes))
        ) {
          throw new Error('Aliases must share one physical-device budget/F0/H');
        }
      }
    }
  }

  async reserveFixture(name: string, bytes: bigint): Promise<ReservationClaim> {
    this.bytes(bytes, true);
    const target = this.target(name);
    return await this.db.transaction(async (manager) => {
      await this.lock(manager, target.deviceGroup);
      await this.admit(manager, target, bytes);
      const [row] = await manager.query<LedgerRow[]>(
        `INSERT INTO video_resource_reservations(device_group,projected_bytes,fence,lease_until)
         VALUES($1,$2,1,clock_timestamp()+interval '60 seconds') RETURNING *`,
        [target.deviceGroup, bytes.toString()],
      );
      return this.claim(row);
    });
  }

  async reserveUpload(
    name: string,
    binding: UploadBinding,
  ): Promise<ReservationClaim> {
    const target = this.target(name);
    return await this.db.transaction(async (manager) => {
      await this.lock(manager, target.deviceGroup);
      const session = await this.session(manager, binding);
      const [existing] = await manager.query<LedgerRow[]>(
        `SELECT * FROM video_resource_reservations WHERE upload_session_id=$1
         AND device_group=$2 AND writer_state <> 'released' FOR UPDATE`,
        [binding.sessionId, target.deviceGroup],
      );
      if (existing) {
        // Retained/stale writers cannot be reclaimed or double-reserved by time.
        await this.live(manager, existing);
        await this.admit(manager, target, 0n);
        return this.claim(existing);
      }
      const projected = 2n * BigInt(session.expected_size) + 2n * MiB;
      await this.admit(manager, target, projected);
      const [row] = await manager.query<LedgerRow[]>(
        `INSERT INTO video_resource_reservations(video_id,generation,upload_session_id,
         device_group,projected_bytes,fence,lease_until) VALUES($1,$2,$3,$4,$5,1,
         clock_timestamp()+interval '60 seconds') RETURNING *`,
        [
          binding.videoId,
          binding.generation,
          binding.sessionId,
          target.deviceGroup,
          projected.toString(),
        ],
      );
      return this.claim(row);
    });
  }

  // Renew only an existing upload reservation under its physical-device lock.
  // Expired leases do NOT release/reallocate uncertain capacity. A session claim
  // serializes signing/abort; every renewal invalidates older quiescence proofs.
  async resumeUpload(
    name: string,
    binding: UploadBinding,
  ): Promise<ReservationClaim> {
    const target = this.target(name);
    return await this.db.transaction(async (manager) => {
      await this.lock(manager, target.deviceGroup);
      await this.session(manager, binding, true);
      const [row] = await manager.query<LedgerRow[]>(
        `SELECT * FROM video_resource_reservations WHERE upload_session_id=$1 AND video_id=$2
          AND generation=$3 AND device_group=$4 AND writer_state<>'released' FOR UPDATE`,
        [
          binding.sessionId,
          binding.videoId,
          binding.generation,
          target.deviceGroup,
        ],
      );
      if (!row) throw new ReservationConflictException();
      await this.admit(manager, target, 0n);
      const [[updated]] = await manager.query<[LedgerRow[], number]>(
        `UPDATE video_resource_reservations SET fence=fence+1,lease_until=clock_timestamp()+interval '60 seconds',
          updated_at=clock_timestamp() WHERE id=$1 AND fence=$2 RETURNING *`,
        [row.id, row.fence],
      );
      return this.claim(updated);
    });
  }

  // Before exposing a signed URL or starting external create/fixture I/O.
  // SI-03.4.2 resumes ONLY the same initiating reservation: no new PUT capability,
  // no release/reclaim or claim that the previous remote writer is quiescent.
  async resumeInitiation(
    name: string,
    binding: UploadBinding,
  ): Promise<ReservationClaim> {
    const target = this.target(name);
    return await this.db.transaction(async (manager) => {
      await this.lock(manager, target.deviceGroup);
      const [session] = await manager.query<{ expected_size: string }[]>(
        `SELECT expected_size FROM video_upload_sessions WHERE id=$1 AND video_id=$2
         AND generation=$3 AND status='initiating' AND expires_at>clock_timestamp() FOR UPDATE`,
        [binding.sessionId, binding.videoId, binding.generation],
      );
      if (!session) throw new ReservationConflictException();
      const [existing] = await manager.query<LedgerRow[]>(
        `SELECT * FROM video_resource_reservations WHERE upload_session_id=$1
         AND device_group=$2 AND writer_state <> 'released' FOR UPDATE`,
        [binding.sessionId, target.deviceGroup],
      );
      const projected = 2n * BigInt(session.expected_size) + 2n * MiB;
      if (existing) {
        if (
          existing.last_signed_put_expires_at !== null ||
          BigInt(existing.projected_bytes) !== projected
        )
          throw new ReservationConflictException();
        await this.admit(manager, target, 0n);
        const [[row]] = await manager.query<[LedgerRow[], number]>(
          `UPDATE video_resource_reservations SET fence=fence+1,
           lease_until=clock_timestamp()+interval '60 seconds',updated_at=clock_timestamp()
           WHERE id=$1 AND fence=$2 RETURNING *`,
          [existing.id, existing.fence],
        );
        return this.claim(row);
      }
      await this.admit(manager, target, projected);
      const [row] = await manager.query<LedgerRow[]>(
        `INSERT INTO video_resource_reservations(video_id,generation,upload_session_id,
         device_group,projected_bytes,fence,lease_until) VALUES($1,$2,$3,$4,$5,1,
         clock_timestamp()+interval '60 seconds') RETURNING *`,
        [
          binding.videoId,
          binding.generation,
          binding.sessionId,
          target.deviceGroup,
          projected.toString(),
        ],
      );
      return this.claim(row);
    });
  }

  // Before exposing a signed URL or starting external create/fixture I/O.
  // Persist uncertainty FIRST; a failed/ambiguous external call retains capacity.
  async markExternalWriter(
    claim: ReservationClaim,
    putExpiresAt: Date | null = null,
  ): Promise<ReservationClaim> {
    return await this.change(claim, async (manager, row, target) => {
      await this.live(manager, row);
      await this.admit(manager, target, 0n);
      if (row.upload_session_id !== null) {
        await this.session(
          manager,
          {
            videoId: row.video_id!,
            sessionId: row.upload_session_id,
            generation: row.generation,
          },
          putExpiresAt !== null,
        );
      } else if (putExpiresAt !== null)
        throw new ReservationConflictException();
      if (putExpiresAt !== null) {
        const now = await this.now(manager);
        if (
          !Number.isFinite(putExpiresAt.getTime()) ||
          putExpiresAt <= now ||
          putExpiresAt.getTime() > now.getTime() + 900000
        )
          throw new ReservationConflictException();
      }
      const [[updated]] = await manager.query<[LedgerRow[], number]>(
        `UPDATE video_resource_reservations SET writer_state='unresolved',
         last_signed_put_expires_at=GREATEST(last_signed_put_expires_at,$3::timestamptz),
         fence=fence+1,updated_at=clock_timestamp() WHERE id=$1 AND fence=$2 RETURNING *`,
        [row.id, row.fence, putExpiresAt],
      );
      return this.claim(updated);
    });
  }

  async heartbeat(claim: ReservationClaim): Promise<ReservationClaim> {
    return await this.change(claim, async (manager, row) => {
      await this.live(manager, row);
      const [[updated]] = await manager.query<[LedgerRow[], number]>(
        `UPDATE video_resource_reservations SET lease_until=clock_timestamp()+interval '60 seconds',
        fence=fence+1,updated_at=clock_timestamp() WHERE id=$1 AND fence=$2 RETURNING *`,
        [row.id, row.fence],
      );
      return this.claim(updated);
    });
  }

  // Measured allocated/coexisting bytes only (not declared size or ListParts
  // guesses). F already includes them. Dynamic projection belongs to SI-03.7.3.
  async reconcileMaterialized(
    claim: ReservationClaim,
    bytes: bigint,
  ): Promise<ReservationClaim> {
    this.bytes(bytes);
    return await this.change(claim, async (manager, row) => {
      await this.live(manager, row);
      if (bytes < BigInt(row.materialized_bytes))
        throw new ReservationConflictException();
      const [[updated]] = await manager.query<[LedgerRow[], number]>(
        `UPDATE video_resource_reservations SET materialized_bytes=$3,fence=fence+1,
         updated_at=clock_timestamp() WHERE id=$1 AND fence=$2 RETURNING *`,
        [row.id, row.fence, bytes.toString()],
      );
      return this.claim(updated);
    });
  }

  async release(
    claim: ReservationClaim,
    proof: QuiescenceProof,
  ): Promise<ReservationClaim> {
    this.bytes(proof.materializedBytes);
    return await this.change(claim, async (manager, row) => {
      const now = await this.now(manager);
      if (
        proof.reservation?.id !== row.id ||
        proof.reservation?.deviceGroup !== row.device_group ||
        proof.reservation?.fence !== row.fence ||
        !proof.localWriterClosed ||
        !proof.externalWritesStopped ||
        !proof.filesReconciled ||
        (row.upload_session_id !== null &&
          (!proof.abortConfirmed || !proof.partsAbsent)) ||
        !Number.isFinite(proof.observedAt.getTime()) ||
        proof.observedAt < row.updated_at ||
        proof.observedAt > now ||
        (row.last_signed_put_expires_at !== null &&
          proof.observedAt <= row.last_signed_put_expires_at)
      ) {
        throw new ReservationConflictException();
      }
      const [[updated]] = await manager.query<[LedgerRow[], number]>(
        `UPDATE video_resource_reservations SET writer_state='released',materialized_bytes=$3,
         lease_until=NULL,fence=fence+1,updated_at=clock_timestamp()
         WHERE id=$1 AND fence=$2 RETURNING *`,
        [row.id, row.fence, proof.materializedBytes.toString()],
      );
      return this.claim(updated);
    });
  }

  private async change(
    claim: ReservationClaim,
    work: (
      manager: EntityManager,
      row: LedgerRow,
      target: ResourceTarget,
    ) => Promise<ReservationClaim>,
  ): Promise<ReservationClaim> {
    const target = this.targets.find(
      (entry) => entry.deviceGroup === claim.deviceGroup,
    );
    if (!target) throw new ReservationConflictException();
    return await this.db.transaction(async (manager) => {
      await this.lock(manager, target.deviceGroup);
      const [row] = await manager.query<LedgerRow[]>(
        'SELECT * FROM video_resource_reservations WHERE id=$1 AND device_group=$2 AND fence=$3 FOR UPDATE',
        [claim.id, claim.deviceGroup, claim.fence],
      );
      if (!row || row.writer_state === 'released')
        throw new ReservationConflictException();
      return await work(manager, row, target);
    });
  }

  private async session(
    manager: EntityManager,
    binding: UploadBinding,
    signing = false,
  ) {
    const [session] = await manager.query<{ expected_size: string }[]>(
      `SELECT expected_size FROM video_upload_sessions WHERE id=$1 AND video_id=$2
      AND generation=$3 AND status = ANY($4::varchar[]) AND expires_at>clock_timestamp() FOR UPDATE`,
      [
        binding.sessionId,
        binding.videoId,
        binding.generation,
        signing ? ['uploading'] : ['initiating', 'uploading'],
      ],
    );
    if (!session) throw new ReservationConflictException();
    return session;
  }

  private async live(manager: EntityManager, row: LedgerRow): Promise<void> {
    if (
      row.lease_until === null ||
      row.lease_until <= (await this.now(manager))
    )
      throw new ReservationConflictException();
  }

  private async now(manager: EntityManager): Promise<Date> {
    const [clock] = await manager.query<{ now: Date }[]>(
      'SELECT clock_timestamp() AS now',
    );
    return clock.now;
  }

  private async lock(manager: EntityManager, group: string): Promise<void> {
    await manager.query(
      'SELECT pg_advisory_xact_lock(hashtextextended($1,0))',
      [`resource-admission:${group}`],
    );
  }

  private async admit(
    manager: EntityManager,
    target: ResourceTarget,
    growth: bigint,
  ): Promise<void> {
    let available: bigint | undefined;
    for (const peer of this.targets.filter(
      (entry) => entry.deviceGroup === target.deviceGroup,
    )) {
      let measured: Awaited<ReturnType<FilesystemCapacityService['inspect']>>;
      try {
        measured = await this.capacity.inspect(peer);
      } catch {
        throw new StorageUnavailableException();
      }
      if (
        measured.uid !== peer.expectedUid ||
        measured.device !== peer.expectedDevice ||
        measured.availableBytes < 0n
      ) {
        throw new StorageUnavailableException();
      }
      available =
        available === undefined || measured.availableBytes < available
          ? measured.availableBytes
          : available;
    }
    const [ledger] = await manager.query<{ growth: string }[]>(
      `SELECT COALESCE(SUM(GREATEST(projected_bytes-materialized_bytes,0)),0)::text AS growth
       FROM video_resource_reservations WHERE device_group=$1 AND writer_state <> 'released'`,
      [target.deviceGroup],
    );
    const minimum = (target.budget === 'host' ? 5n : 1n) * GiB;
    const fraction = (target.initialAvailableBytes + 9n) / 10n;
    const headroom = fraction > minimum ? fraction : minimum;
    if (
      available === undefined ||
      growth + BigInt(ledger.growth) + headroom + target.otherGrowthBytes >
        available
    ) {
      throw new StorageUnavailableException();
    }
  }

  private target(name: string): ResourceTarget {
    const target = this.targets.find((entry) => entry.name === name);
    if (!target) throw new StorageUnavailableException();
    return target;
  }

  private bytes(value: bigint, positive = false): void {
    if (
      typeof value !== 'bigint' ||
      value < (positive ? 1n : 0n) ||
      value > MAX_BIGINT
    )
      throw new Error('Invalid resource growth');
  }

  private claim(row: LedgerRow): ReservationClaim {
    if (!row) throw new ReservationConflictException();
    return { id: row.id, fence: row.fence, deviceGroup: row.device_group };
  }
}
