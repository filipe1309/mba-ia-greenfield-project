import { join, normalize } from 'node:path';
import {
  parseProcessingJob,
  ProcessingFenceError,
} from '../processing/processing-job';
import {
  snapshotExecution,
  sameExecution,
} from './processing-execution-identity';
import type { ExecutionClaim } from './processing-execution-store.service';
import type { ProcessingPayload } from './entities/processing-outbox.entity';

export const MAX_PROCESSING_BINDING_BYTES = 32768;
export const PROCESSING_WRITER_NAMES = {
  source: 'input.media',
  'local-playback': 'playback.mp4',
  // +faststart is inside the SAME playback producer/in-place operation. The
  // ledger still reserves two O; no fictitious separate filename/capability.
  'local-thumbnail': 'thumbnail.jpg',
  'local-thumbnail-fallback': 'thumbnail-fallback.jpg',
  'remote-playback': 'playback.mp4',
  'remote-thumbnail': 'thumbnail.jpg',
  'remote-thumbnail-fallback': 'thumbnail-fallback.jpg',
} as const;
export type ProcessingWriterRole = keyof typeof PROCESSING_WRITER_NAMES;
export interface ProcessingObservation {
  bytes: string;
  localClosed: boolean;
  transportClosed: boolean;
  complete: boolean;
  remoteUncertain: boolean;
  abortAcknowledged: boolean;
}
export interface ProcessingWriter {
  role: ProcessingWriterRole;
  path: string;
  key: string | null;
  contentType: 'video/mp4' | 'image/jpeg' | null;
  metadata: Record<string, string> | null;
  cap: string;
  expectedBytes: string;
  identity: {
    dev: string;
    ino: string;
    mtimeNs: string;
    ctimeNs: string;
  } | null;
  uploadId: string | null;
  phase: 'uncertain' | 'settled';
  observation: ProcessingObservation | null;
}
export interface ProcessingBinding {
  version: 1;
  attemptId: string;
  payload: ProcessingPayload;
  execution: ExecutionClaim | null;
  workspace: { root: string; cwd: string; uid: number; device: string };
  source: {
    bucket: string;
    key: string;
    etag: string;
    bytes: string;
    metadata: {
      'video-id': string;
      'session-id': string;
      generation: string;
      'declared-size': string;
    };
  };
  reservations: {
    id: string;
    deviceGroup: string;
    fence: string;
    bytes: string;
  }[];
  limits: { input: string; mp4: string; jpeg: string };
  writers: ProcessingWriter[];
}

export function processingWriterDetails(
  document: ProcessingBinding,
  role: ProcessingWriterRole,
  key: string | null,
  expectedBytes: string,
): Pick<ProcessingWriter, 'contentType' | 'metadata'> {
  if (role === 'source')
    return { contentType: null, metadata: { ...document.source.metadata } };
  if (!role.startsWith('remote-')) return { contentType: null, metadata: null };
  const artifact = role.slice('remote-'.length);
  return {
    contentType: role === 'remote-playback' ? 'video/mp4' : 'image/jpeg',
    metadata: {
      'video-id': document.payload.videoId,
      'session-id': document.source.metadata['session-id'],
      generation: String(document.payload.generation),
      'execution-fence': document.execution!.fence,
      'attempt-id': document.attemptId,
      'artifact-kind': artifact,
      'artifact-bytes': expectedBytes,
      'artifact-key': key!,
    },
  };
}

export function bindingBytes(
  value: unknown,
  positive = false,
): asserts value is string {
  if (
    typeof value !== 'string' ||
    !/^(0|[1-9][0-9]{0,18})$/.test(value) ||
    BigInt(value) < (positive ? 1n : 0n) ||
    BigInt(value) > 9223372036854775807n
  )
    fail();
}
export function bindingUuid(value: unknown): asserts value is string {
  if (
    typeof value !== 'string' ||
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)
  )
    fail();
}
function exact(
  value: unknown,
  keys: string,
): asserts value is Record<string, unknown> {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).sort().join(',') !== keys.split(',').sort().join(',')
  )
    fail();
}
function text(value: unknown, max: number): asserts value is string {
  if (
    typeof value !== 'string' ||
    !value ||
    Buffer.byteLength(value) > max ||
    hasControlCharacters(value)
  )
    fail();
}
function path(value: unknown): asserts value is string {
  text(value, 1024);
  if (
    !/^\/[A-Za-z0-9_./-]+$/.test(value) ||
    value === '/' ||
    normalize(value) !== value ||
    value.split('/').some((part) => part === '.' || part === '..')
  )
    fail();
}
function fail(): never {
  throw new ProcessingFenceError();
}

function hasControlCharacters(value: string): boolean {
  return [...value].some((character) => {
    const code = character.charCodeAt(0);
    return code < 32 || code === 127;
  });
}

/** Closed, bounded, PRIVATE operational data. No arbitrary metadata, URLs,
 * handles, receipt serialization, PID-as-proof, credentials or client evidence.
 * Runtime ports remain trusted; JSON observations are NEVER proof capabilities.
 * Traversal is bounded before stringify and rejects accessors/custom prototypes. */
export function parseProcessingBinding(input: unknown): ProcessingBinding {
  let nodes = 0;
  const copy = (value: unknown, depth: number): unknown => {
    if (++nodes > 1024 || depth > 9) fail();
    if (value === null || typeof value === 'boolean') return value;
    if (typeof value === 'string') {
      if (
        Buffer.byteLength(value) > MAX_PROCESSING_BINDING_BYTES ||
        hasControlCharacters(value)
      )
        fail();
      return value;
    }
    if (typeof value === 'number' && Number.isSafeInteger(value)) return value;
    if (Array.isArray(value)) {
      if (value.length > 8) fail();
      return value.map((entry) => copy(entry, depth + 1));
    }
    if (
      !value ||
      typeof value !== 'object' ||
      Object.getPrototypeOf(value) !== Object.prototype ||
      Reflect.ownKeys(value).length > 16
    )
      fail();
    const result: Record<string, unknown> = {};
    for (const [key, descriptor] of Object.entries(
      Object.getOwnPropertyDescriptors(value),
    )) {
      if (
        !descriptor.enumerable ||
        !('value' in descriptor) ||
        key === '__proto__'
      )
        fail();
      result[key] = copy(descriptor.value, depth + 1);
    }
    return result;
  };
  const data = copy(input, 0);
  // Pretty JSON conservatively includes more whitespace than PostgreSQL jsonb
  // text. The database CHECK is authoritative for its own representation.
  if (
    Buffer.byteLength(JSON.stringify(data, null, 2)) >
    MAX_PROCESSING_BINDING_BYTES
  )
    fail();
  exact(
    data,
    'version,attemptId,payload,execution,workspace,source,reservations,limits,writers',
  );
  if (data.version !== 1) fail();
  bindingUuid(data.attemptId);
  const payload = parseProcessingJob(data.payload);
  if (data.execution !== null) {
    exact(data.execution, 'payload,fence,attempt');
    const execution = snapshotExecution(
      data.execution as unknown as ExecutionClaim,
    );
    if (!sameExecution(execution, { ...execution, payload })) fail();
  }
  exact(data.workspace, 'root,cwd,uid,device');
  const workspace = data.workspace;
  path(workspace.root);
  path(workspace.cwd);
  bindingBytes(workspace.device, true);
  if (
    !Number.isSafeInteger(workspace.uid) ||
    Number(workspace.uid) <= 0 ||
    workspace.cwd !== join(workspace.root, data.attemptId)
  )
    fail();
  exact(data.source, 'bucket,key,etag,bytes,metadata');
  const source = data.source;
  text(source.bucket, 63);
  text(source.etag, 256);
  bindingBytes(source.bytes, true);
  if (
    !/^[a-z0-9][a-z0-9.-]*[a-z0-9]$/.test(source.bucket) ||
    source.key !== payload.originalKey
  )
    fail();
  exact(source.metadata, 'video-id,session-id,generation,declared-size');
  bindingUuid(source.metadata['session-id']);
  if (
    source.metadata['video-id'] !== payload.videoId ||
    source.metadata.generation !== String(payload.generation) ||
    source.metadata['declared-size'] !== source.bytes
  )
    fail();
  if (
    !Array.isArray(data.reservations) ||
    data.reservations.length < 1 ||
    data.reservations.length > 3
  )
    fail();
  const ids = new Set<string>();
  const groups = new Set<string>();
  for (const reservation of data.reservations) {
    exact(reservation, 'id,deviceGroup,fence,bytes');
    bindingUuid(reservation.id);
    bindingBytes(reservation.fence, true);
    bindingBytes(reservation.bytes, true);
    text(reservation.deviceGroup, 128);
    if (
      !/^[A-Za-z0-9_-]+$/.test(reservation.deviceGroup) ||
      ids.has(reservation.id) ||
      groups.has(reservation.deviceGroup)
    )
      fail();
    ids.add(reservation.id);
    groups.add(reservation.deviceGroup);
  }
  exact(data.limits, 'input,mp4,jpeg');
  for (const limit of Object.values(data.limits)) bindingBytes(limit, true);
  if (data.limits.input !== source.bytes) fail();
  if (!Array.isArray(data.writers) || data.writers.length > 8) fail();
  const roles = new Set<string>();
  let remoteJpegs = 0;
  for (const value of data.writers) {
    exact(
      value,
      'role,path,key,contentType,metadata,cap,expectedBytes,identity,uploadId,phase,observation',
    );
    if (
      typeof value.role !== 'string' ||
      !Object.hasOwn(PROCESSING_WRITER_NAMES, value.role) ||
      roles.has(value.role)
    )
      fail();
    const role = value.role as ProcessingWriterRole;
    roles.add(role);
    const remote = role.startsWith('remote-');
    if (role.startsWith('remote-thumbnail') && ++remoteJpegs > 1) fail();
    if (remote && data.execution === null) fail();
    if (value.path !== join(workspace.cwd, PROCESSING_WRITER_NAMES[role]))
      fail();
    bindingBytes(value.cap, true);
    bindingBytes(value.expectedBytes, true);
    const ceiling =
      role === 'source'
        ? data.limits.input
        : role.includes('thumbnail')
          ? data.limits.jpeg
          : data.limits.mp4;
    if (
      value.cap !== ceiling ||
      BigInt(value.expectedBytes) > BigInt(value.cap)
    )
      fail();
    if (remote) {
      const execution = data.execution as unknown as ExecutionClaim;
      text(value.key, 1024);
      const prefix = `processed/${payload.videoId}/g${payload.generation}/f${execution.fence}/${data.attemptId}/`;
      if (!value.key.startsWith(prefix)) fail();
      const suffix = value.key.slice(prefix.length).split('/');
      bindingUuid(suffix[0]);
      if (suffix.length !== 2 || suffix[1] !== PROCESSING_WRITER_NAMES[role])
        fail();
      exact(value.identity, 'dev,ino,mtimeNs,ctimeNs');
      for (const part of Object.values(value.identity)) bindingBytes(part);
      if (value.identity.dev !== workspace.device) fail();
    } else if (
      value.key !== (role === 'source' ? source.key : null) ||
      value.identity !== null
    )
      fail();
    const expectedDetails = processingWriterDetails(
      data as unknown as ProcessingBinding,
      role,
      value.key as string | null,
      value.expectedBytes,
    );
    if (value.contentType !== expectedDetails.contentType) fail();
    if (expectedDetails.metadata === null) {
      if (value.metadata !== null) fail();
    } else {
      exact(value.metadata, Object.keys(expectedDetails.metadata).join(','));
      for (const [key, expected] of Object.entries(expectedDetails.metadata))
        if (value.metadata[key] !== expected) fail();
    }
    if (value.uploadId !== null) {
      if (!remote) fail();
      text(value.uploadId, 1024);
      if (!/^[A-Za-z0-9+/_=.-]+$/.test(value.uploadId)) fail();
    }
    if (!['uncertain', 'settled'].includes(String(value.phase))) fail();
    if (value.observation !== null) {
      exact(
        value.observation,
        'bytes,localClosed,transportClosed,complete,remoteUncertain,abortAcknowledged',
      );
      const observation = value.observation;
      bindingBytes(observation.bytes);
      if (BigInt(observation.bytes) > BigInt(value.cap)) fail();
      for (const field of [
        'localClosed',
        'transportClosed',
        'complete',
        'remoteUncertain',
        'abortAcknowledged',
      ]) {
        if (typeof observation[field] !== 'boolean') fail();
      }
      if (
        !remote &&
        (observation.remoteUncertain || observation.abortAcknowledged)
      )
        fail();
      if (
        observation.complete &&
        (!observation.localClosed ||
          !observation.transportClosed ||
          observation.remoteUncertain ||
          ((remote || role === 'source') &&
            observation.bytes !== value.expectedBytes) ||
          (remote && value.uploadId === null))
      )
        fail();
      const settled =
        observation.localClosed &&
        observation.transportClosed &&
        !observation.remoteUncertain;
      if (value.phase !== (settled ? 'settled' : 'uncertain')) fail();
    } else if (value.phase !== 'uncertain') fail();
  }
  const freeze = (value: unknown): void => {
    if (value && typeof value === 'object') {
      for (const child of Object.values(value)) freeze(child);
      Object.freeze(value);
    }
  };
  freeze(data);
  return data as unknown as ProcessingBinding;
}
