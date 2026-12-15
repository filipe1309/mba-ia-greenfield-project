import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { DataSource, type EntityManager } from 'typeorm';
import { PHASE03_DEFAULTS } from '../config/phase03.constants';
import { FilesystemCapacityService } from '../processing/filesystem-capacity.service';
import { ProcessingFenceError } from '../processing/processing-job';
import {
  RESOURCE_TARGETS,
  type ResourceTarget,
} from '../processing/resource-admission.types';
import {
  projectProcessingResources,
  processingReservationRequirement,
  type ProcessingProjectionInput,
} from '../processing/processing-resource-projection';
import {
  parseProcessingBinding,
  processingWriterDetails,
  type ProcessingBinding,
  type ProcessingWriter,
  type ProcessingWriterRole,
  type ProcessingObservation,
} from './processing-binding';
import {
  snapshotExecution,
  sameExecution,
} from './processing-execution-identity';
import type { ExecutionClaim } from './processing-execution-store.service';

export interface StageProcessingAttempt {
  readonly payload: ProcessingBinding['payload'];
  readonly attemptId: string;
  readonly workspace: Omit<ProcessingBinding['workspace'], 'cwd'>;
  readonly source: ProcessingBinding['source'];
  /** Trusted, justified geometry/envelope, NOT a client quota/CRF guarantee. */
  readonly projection: ProcessingProjectionInput;
}
export interface ProcessingRegistryHandle {
  readonly anchorId: string;
  /** Snapshot of ALL dedicated reservation fences. Every mutation returns a
   * new handle. Caller serializes access; an old handle must fail, not renew. */
  readonly binding: ProcessingBinding;
}
export type ProcessingWriterInput = Pick<
  ProcessingWriter,
  'role' | 'path' | 'key' | 'cap' | 'expectedBytes' | 'identity'
>;
interface LedgerRow {
  id: string;
  video_id: string;
  generation: number;
  upload_session_id: string | null;
  device_group: string;
  fence: string;
  projected_bytes: string;
  materialized_bytes: string;
  writer_state: string;
  live: boolean | null;
  processing_binding: unknown;
}

/** Videos-owned bounded concurrency-one manifest, NOT transport proof issuer.
 * No provider is registered in API/worker. Opt-in module itself is disabled
 * until a CLI-generated migration is applied and verified. Never release,
 * shrink, delete, ready, resume unknown attempts or reconstruct WeakMap proofs.
 * Source HEAD/envelope inputs are trusted internal observations, not HTTP data.
 * Every I/O caller must await successful registration before starting work.
 * Lost commit ACK propagates; retained ledger is NOT evidence of no activity. */
@Injectable()
export class ProcessingWriterRegistryService {
  private readonly targets: readonly ResourceTarget[];

  constructor(
    private readonly db: DataSource,
    private readonly capacity: FilesystemCapacityService,
    @Inject(RESOURCE_TARGETS) targets: ResourceTarget[],
  ) {
    this.targets = Object.freeze(
      targets.map((target) => Object.freeze({ ...target })),
    );
    if (
      !targets.length ||
      targets.some(
        (target) =>
          !target.name ||
          !target.path ||
          !/^[A-Za-z0-9_-]{1,128}$/.test(target.deviceGroup),
      )
    )
      throw new ProcessingFenceError();
    for (const target of this.targets)
      for (const peer of this.targets) {
        if (
          (target.deviceGroup === peer.deviceGroup) !==
            (target.expectedDevice === peer.expectedDevice) ||
          (target.deviceGroup === peer.deviceGroup &&
            (target.budget !== peer.budget ||
              target.initialAvailableBytes !== peer.initialAvailableBytes ||
              target.otherGrowthBytes !== peer.otherGrowthBytes)) ||
          (target.name === peer.name && target !== peer)
        )
          throw new ProcessingFenceError();
      }
  }

  async stage(
    input: StageProcessingAttempt,
  ): Promise<ProcessingRegistryHandle> {
    // Snapshot everything before first await. Conservative full allocation is
    // made BEFORE staging download/probe. Adaptive staged top-up is deferred;
    // caller must already supply a justified fixed O, never borrow upload 2I.
    const projectionInput: ProcessingProjectionInput = {
      ...input.projection,
      allocation: {
        ...input.projection.allocation,
        fixture: { ...input.projection.allocation.fixture },
        scratch: { ...input.projection.allocation.scratch },
        storage: { ...input.projection.allocation.storage },
      },
      fixture: input.projection.fixture
        ? this.target(input.projection.fixture)
        : null,
      scratch: this.target(input.projection.scratch),
      storage: this.target(input.projection.storage),
    };
    if (
      projectionInput.allocation.multipartPartBytes !==
      BigInt(PHASE03_DEFAULTS.partSizeBytes)
    ) {
      throw new ProcessingFenceError();
    }
    const projections = [...projectProcessingResources(projectionInput)].sort(
      (left, right) =>
        left.deviceGroup < right.deviceGroup
          ? -1
          : left.deviceGroup > right.deviceGroup
            ? 1
            : 0,
    );
    const prepared = parseProcessingBinding({
      version: 1,
      attemptId: input.attemptId,
      payload: input.payload,
      execution: null,
      workspace: {
        ...input.workspace,
        cwd: join(input.workspace.root, input.attemptId),
      },
      source: input.source,
      limits: {
        input: projectionInput.inputBytes.toString(),
        mp4: projectionInput.outputEnvelopeBytes.toString(),
        jpeg: projectionInput.jpegCeilingBytes.toString(),
      },
      writers: [],
      reservations: projections.map((projection) => ({
        id: randomUUID(),
        deviceGroup: projection.deviceGroup,
        fence: '1',
        bytes: projection.projectedBytes.toString(),
      })),
    });
    if (
      prepared.workspace.root !== projectionInput.scratch.path ||
      prepared.workspace.uid !== projectionInput.scratch.expectedUid ||
      prepared.workspace.device !== projectionInput.scratch.expectedDevice
    )
      throw new ProcessingFenceError();
    const anchorId = prepared.reservations[0].id;
    return await this.db.transaction(async (manager) => {
      await this.limits(manager);
      await this.devices(manager, prepared);
      await this.ownership(manager, prepared);
      // One attempt per video generation. Expired/unresolved old rows MUST
      // block reuse. No rebind, TTL reclamation, or overwriting old manifest.
      const previous = await manager.query<{ id: string }[]>(
        `SELECT id FROM video_resource_reservations WHERE video_id=$1 AND generation=$2
           AND processing_binding IS NOT NULL AND writer_state<>'released' LIMIT 1`,
        [prepared.payload.videoId, prepared.payload.generation],
      );
      if (previous.length) throw new ProcessingFenceError();
      for (const projection of projections) {
        let available: bigint | undefined;
        for (const target of this.targets.filter(
          (entry) => entry.deviceGroup === projection.deviceGroup,
        )) {
          const measured = await this.capacity.inspect(target);
          if (
            measured.device !== target.expectedDevice ||
            measured.uid !== target.expectedUid ||
            measured.availableBytes < 0n
          ) {
            throw new ProcessingFenceError();
          }
          available =
            available === undefined || measured.availableBytes < available
              ? measured.availableBytes
              : available;
        }
        const [ledger] = await manager.query<{ growth: string }[]>(
          `SELECT COALESCE(SUM(GREATEST(projected_bytes-materialized_bytes,0)),0)::text AS growth
             FROM video_resource_reservations WHERE device_group=$1 AND writer_state<>'released'`,
          [projection.deviceGroup],
        );
        const required = processingReservationRequirement(projection, {
          materializedBytes: 0n,
          otherReservedGrowthBytes: BigInt(ledger.growth),
        });
        if (
          available === undefined ||
          available < required.requiredAvailableBytes
        )
          throw new ProcessingFenceError();
      }
      for (const reservation of prepared.reservations) {
        await manager.query(
          `INSERT INTO video_resource_reservations(id,video_id,generation,device_group,projected_bytes,
             fence,writer_state,lease_until,processing_binding)
           VALUES($1,$2,$3,$4,$5,1,'unresolved',clock_timestamp()+interval '60 seconds',$6::jsonb)`,
          [
            reservation.id,
            prepared.payload.videoId,
            prepared.payload.generation,
            reservation.deviceGroup,
            reservation.bytes,
            reservation.id === anchorId ? JSON.stringify(prepared) : null,
          ],
        );
      }
      await this.ownership(manager, prepared); // lease/due check after statfs and inserts
      await this.liveReservations(manager, prepared);
      return this.handle(anchorId, prepared);
    });
  }

  async bindExecution(
    input: ProcessingRegistryHandle,
    value: ExecutionClaim,
  ): Promise<ProcessingRegistryHandle> {
    const claim = snapshotExecution(value);
    return await this.change(
      input,
      async (document, manager) => {
        if (
          document.execution ||
          document.writers.some(
            (writer) =>
              writer.phase !== 'settled' || !writer.observation?.complete,
          )
        ) {
          throw new ProcessingFenceError();
        }
        const next = parseProcessingBinding({ ...document, execution: claim });
        await this.ownership(manager, next);
        return next;
      },
      true,
    );
  }

  async register(
    input: ProcessingRegistryHandle,
    value: ProcessingWriterInput,
  ): Promise<ProcessingRegistryHandle> {
    // Validate/snapshot public binding synchronously before taking DB locks.
    const handle = this.handle(input.anchorId, input.binding);
    if (!handle.binding.execution && value.role !== 'source')
      throw new ProcessingFenceError();
    const candidate = parseProcessingBinding({
      ...handle.binding,
      writers: [
        ...handle.binding.writers,
        {
          ...value,
          ...processingWriterDetails(
            handle.binding,
            value.role,
            value.key,
            value.expectedBytes,
          ),
          uploadId: null,
          phase: 'uncertain',
          observation: null,
        },
      ],
    });
    return await this.change(input, (document) => {
      if (document.writers.some((writer) => writer.phase !== 'settled'))
        return Promise.reject(new ProcessingFenceError());
      return Promise.resolve(candidate);
    });
  }

  async bindUpload(
    input: ProcessingRegistryHandle,
    role: ProcessingWriterRole,
    uploadId: string,
  ): Promise<ProcessingRegistryHandle> {
    return await this.change(input, (document) => {
      const writer = document.writers.find((entry) => entry.role === role);
      if (
        !writer ||
        !role.startsWith('remote-') ||
        writer.uploadId !== null ||
        writer.phase !== 'uncertain' ||
        writer.observation
      ) {
        return Promise.reject(new ProcessingFenceError());
      }
      return Promise.resolve(
        parseProcessingBinding({
          ...document,
          writers: document.writers.map((entry) =>
            entry === writer ? { ...entry, uploadId } : entry,
          ),
        }),
      );
    });
  }

  async record(
    input: ProcessingRegistryHandle,
    role: ProcessingWriterRole,
    observation: ProcessingObservation,
  ): Promise<ProcessingRegistryHandle> {
    const captured = { ...observation };
    return await this.change(input, (document) => {
      const writer = document.writers.find((entry) => entry.role === role);
      if (!writer || writer.observation !== null)
        return Promise.reject(new ProcessingFenceError());
      // An uncertain observation cannot be upgraded by another guessed report.
      // Restart/requalification is separate trusted reconciliation, not JSON.
      const phase =
        captured.localClosed &&
        captured.transportClosed &&
        !captured.remoteUncertain
          ? 'settled'
          : 'uncertain';
      return Promise.resolve(
        parseProcessingBinding({
          ...document,
          writers: document.writers.map((entry) =>
            entry === writer
              ? { ...entry, phase, observation: captured }
              : entry,
          ),
        }),
      );
    });
  }

  async inspect(input: ProcessingRegistryHandle): Promise<ProcessingBinding> {
    const handle = this.handle(input.anchorId, input.binding);
    return await this.db.transaction(async (manager) => {
      await this.limits(manager);
      await this.devices(manager, handle.binding);
      await this.ownership(manager, handle.binding);
      const document = await this.rows(manager, handle);
      await this.ownership(manager, document);
      await this.liveReservations(manager, document);
      return document;
    });
  }

  async check(
    input: ProcessingRegistryHandle,
    role?: ProcessingWriterRole,
    beforeParts = false,
  ): Promise<void> {
    const document = await this.inspect(input);
    if (role !== undefined) {
      const writer = document.writers.find((entry) => entry.role === role);
      if (
        !writer ||
        (beforeParts &&
          (!role.startsWith('remote-') ||
            !writer.uploadId ||
            writer.phase !== 'uncertain' ||
            writer.observation))
      )
        throw new ProcessingFenceError();
    } else if (beforeParts) throw new ProcessingFenceError();
  }

  async heartbeat(
    input: ProcessingRegistryHandle,
  ): Promise<ProcessingRegistryHandle> {
    const handle = this.handle(input.anchorId, input.binding);
    return await this.change(handle, async (document, manager) => {
      const reservations: ProcessingBinding['reservations'] = [];
      for (const reservation of document.reservations) {
        if (reservation.id === handle.anchorId) {
          reservations.push(reservation);
          continue;
        }
        const [, count] = await manager.query<[unknown[], number]>(
          `UPDATE video_resource_reservations SET lease_until=clock_timestamp()+interval '60 seconds',
             fence=fence+1,updated_at=clock_timestamp() WHERE id=$1 AND fence=$2
             AND writer_state='unresolved' AND lease_until>clock_timestamp()`,
          [reservation.id, reservation.fence],
        );
        if (count !== 1) throw new ProcessingFenceError();
        reservations.push({
          ...reservation,
          fence: (BigInt(reservation.fence) + 1n).toString(),
        });
      }
      // Anchor renewal shares this transaction, never revives an expired claim.
      const [, count] = await manager.query<[unknown[], number]>(
        `UPDATE video_resource_reservations SET lease_until=clock_timestamp()+interval '60 seconds'
           WHERE id=$1 AND fence=$2 AND lease_until>clock_timestamp() AND writer_state='unresolved'`,
        [
          handle.anchorId,
          document.reservations.find((entry) => entry.id === handle.anchorId)!
            .fence,
        ],
      );
      if (count !== 1) throw new ProcessingFenceError();
      return parseProcessingBinding({ ...document, reservations });
    });
  }

  private async change(
    input: ProcessingRegistryHandle,
    mutate: (
      document: ProcessingBinding,
      manager: EntityManager,
    ) => Promise<ProcessingBinding>,
    bindingExecution = false,
  ): Promise<ProcessingRegistryHandle> {
    const handle = this.handle(input.anchorId, input.binding);
    return await this.db.transaction(async (manager) => {
      await this.limits(manager);
      await this.devices(manager, handle.binding);
      // A stage->execution binding checks the NEW live tuple under the locks;
      // the old staged predicate correctly rejects a claimed execution.
      if (!bindingExecution) await this.ownership(manager, handle.binding);
      else await this.videoOutboxLocks(manager, handle.binding);
      const document = await this.rows(manager, handle);
      const changed = await mutate(document, manager);
      const next = parseProcessingBinding({
        ...changed,
        reservations: changed.reservations.map((reservation) =>
          reservation.id === handle.anchorId
            ? {
                ...reservation,
                fence: (BigInt(reservation.fence) + 1n).toString(),
              }
            : reservation,
        ),
      });
      await this.ownership(manager, next);
      const previous = document.reservations.find(
        (entry) => entry.id === handle.anchorId,
      )!;
      const [, count] = await manager.query<[unknown[], number]>(
        `UPDATE video_resource_reservations SET processing_binding=$3::jsonb,fence=fence+1,
           updated_at=clock_timestamp() WHERE id=$1 AND fence=$2 AND writer_state='unresolved'
           AND lease_until>clock_timestamp()`,
        [handle.anchorId, previous.fence, JSON.stringify(next)],
      );
      if (count !== 1) throw new ProcessingFenceError();
      // Last ownership check occurs after write and all lock waits. Failure
      // rolls back; neither accounting nor lease/fence is silently renewed.
      await this.ownership(manager, next);
      await this.liveReservations(manager, next);
      return this.handle(handle.anchorId, next);
    });
  }

  private async rows(
    manager: EntityManager,
    handle: ProcessingRegistryHandle,
  ): Promise<ProcessingBinding> {
    let document: ProcessingBinding | undefined;
    for (const reservation of [...handle.binding.reservations].sort((a, b) =>
      a.id.localeCompare(b.id, 'en'),
    )) {
      const [row] = await manager.query<LedgerRow[]>(
        `SELECT *,lease_until>clock_timestamp() AS live FROM video_resource_reservations
           WHERE id=$1 FOR UPDATE`,
        [reservation.id],
      );
      if (
        !row ||
        row.device_group !== reservation.deviceGroup ||
        row.fence !== reservation.fence ||
        row.video_id !== handle.binding.payload.videoId ||
        row.generation !== handle.binding.payload.generation ||
        row.upload_session_id !== null ||
        row.writer_state !== 'unresolved' ||
        row.live !== true ||
        row.projected_bytes !== reservation.bytes ||
        row.materialized_bytes !== '0'
      )
        throw new ProcessingFenceError();
      if (row.id === handle.anchorId)
        document = parseProcessingBinding(row.processing_binding);
      else if (row.processing_binding !== null)
        throw new ProcessingFenceError();
    }
    if (!document || !this.equal(document, handle.binding))
      throw new ProcessingFenceError();
    return document;
  }

  private async videoOutboxLocks(
    manager: EntityManager,
    document: ProcessingBinding,
  ): Promise<void> {
    const payload = document.payload;
    const video = await manager.query<{ id: string }[]>(
      `SELECT id FROM videos WHERE id=$1 AND generation=$2 AND original_key=$3 AND original_size=$4 FOR UPDATE`,
      [
        payload.videoId,
        payload.generation,
        payload.originalKey,
        document.source.bytes,
      ],
    );
    const outbox = await manager.query<{ id: string }[]>(
      `SELECT id FROM video_processing_outbox WHERE id=$1 AND video_id=$2 AND generation=$3
         AND payload=$4::jsonb AND terminal_at IS NULL FOR UPDATE`,
      [
        payload.outboxId,
        payload.videoId,
        payload.generation,
        JSON.stringify(payload),
      ],
    );
    if (video.length !== 1 || outbox.length !== 1)
      throw new ProcessingFenceError();
  }

  private async ownership(
    manager: EntityManager,
    document: ProcessingBinding,
  ): Promise<void> {
    await this.videoOutboxLocks(manager, document);
    const { payload, execution } = document;
    const [row] = await manager.query<{ valid: boolean }[]>(
      `SELECT (CASE WHEN $5::bigint IS NULL THEN
         v.status IN ('processing','failed') AND (v.lease_until IS NULL OR v.lease_until<=clock_timestamp())
           AND o.execution_attempts<5 AND o.next_attempt_at<=clock_timestamp()
         ELSE v.status='processing' AND v.processing_fence=$5 AND v.lease_until>clock_timestamp()
           AND o.execution_attempts=$6 END) AS valid
       FROM videos v JOIN video_processing_outbox o ON o.video_id=v.id AND o.generation=v.generation
       WHERE v.id=$1 AND v.generation=$2 AND v.original_key=$3 AND o.id=$4
         AND o.terminal_at IS NULL AND o.payload=$7::jsonb
         AND EXISTS(SELECT 1 FROM video_upload_sessions s WHERE s.id=$8 AND s.video_id=v.id
           AND s.generation=v.generation AND s.expected_size=$9 AND s.status='completed')`,
      [
        payload.videoId,
        payload.generation,
        payload.originalKey,
        payload.outboxId,
        execution?.fence ?? null,
        execution?.attempt ?? null,
        JSON.stringify(payload),
        document.source.metadata['session-id'],
        document.source.bytes,
      ],
    );
    if (
      !row ||
      row.valid !== true ||
      (execution && !sameExecution(execution, { ...execution, payload }))
    )
      throw new ProcessingFenceError();
  }

  private async devices(
    manager: EntityManager,
    document: ProcessingBinding,
  ): Promise<void> {
    // Match ResourceAdmissionService EXACT advisory key/hash seed. All sorted
    // device locks precede video -> outbox -> reservation IDs. Never call the
    // admission service inside a second independent transaction/lock scope.
    for (const group of document.reservations
      .map((entry) => entry.deviceGroup)
      .sort()) {
      if (!this.targets.some((target) => target.deviceGroup === group))
        throw new ProcessingFenceError();
      await manager.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1,0))',
        [`resource-admission:${group}`],
      );
    }
  }
  private async liveReservations(
    manager: EntityManager,
    document: ProcessingBinding,
  ): Promise<void> {
    const [row] = await manager.query<{ count: number }[]>(
      `SELECT count(*)::integer AS count FROM video_resource_reservations WHERE id=ANY($1::uuid[])
         AND writer_state='unresolved' AND lease_until>clock_timestamp()`,
      [document.reservations.map((entry) => entry.id)],
    );
    if (row.count !== document.reservations.length)
      throw new ProcessingFenceError();
  }
  private target(input: ResourceTarget): ResourceTarget {
    const target = this.targets.find((entry) => entry.name === input.name);
    if (
      !target ||
      Object.keys(target).some(
        (key) =>
          target[key as keyof ResourceTarget] !==
          input[key as keyof ResourceTarget],
      )
    ) {
      throw new ProcessingFenceError();
    }
    return target;
  }
  private handle(
    anchorId: string,
    value: ProcessingBinding,
  ): ProcessingRegistryHandle {
    const binding = parseProcessingBinding(value);
    if (!binding.reservations.some((entry) => entry.id === anchorId))
      throw new ProcessingFenceError();
    return Object.freeze({ anchorId, binding });
  }
  private equal(left: unknown, right: unknown): boolean {
    // JSONB object key order is not authority. Canonical recursive comparison
    // after closed bounded validation, arrays deliberately keep semantic order.
    const canonical = (value: unknown): unknown =>
      value && typeof value === 'object'
        ? Array.isArray(value)
          ? value.map(canonical)
          : Object.fromEntries(
              Object.entries(value)
                .sort(([a], [b]) => a.localeCompare(b, 'en'))
                .map(([key, child]) => [key, canonical(child)]),
            )
        : value;
    return JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));
  }
  private async limits(manager: EntityManager): Promise<void> {
    await manager.query("SET LOCAL lock_timeout='2s'");
    await manager.query("SET LOCAL statement_timeout='5s'");
  }
}
