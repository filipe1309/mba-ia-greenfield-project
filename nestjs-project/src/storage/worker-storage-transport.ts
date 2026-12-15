import { AsyncLocalStorage } from 'node:async_hooks';
import {
  Agent,
  request,
  type ClientRequest,
  type IncomingMessage,
} from 'node:http';
import { Agent as SecureAgent, request as secureRequest } from 'node:https';
import { Transform } from 'node:stream';
import {
  S3Client,
  type S3ClientConfig,
  type ServiceOutputTypes,
} from '@aws-sdk/client-s3';
import type { ArtifactStorageCommand } from './worker-artifact-upload';

// Derive the public protocol from the declared direct dependency. No imports
// from undeclared transitive Smithy packages, private fields or global patches.
type Handler = Extract<
  NonNullable<S3ClientConfig['requestHandler']>,
  { handle: unknown }
>;
type WireResult = Awaited<ReturnType<Handler['handle']>>;
interface WireRequest {
  protocol: string;
  method: string;
  hostname: string;
  path: string;
  port?: number;
  headers: Record<string, string>;
  query?: Record<string, string | string[] | null>;
  body?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isWireRequest(value: unknown): value is WireRequest {
  return (
    isRecord(value) &&
    typeof value.protocol === 'string' &&
    typeof value.method === 'string' &&
    typeof value.hostname === 'string' &&
    typeof value.path === 'string' &&
    (value.port === undefined || typeof value.port === 'number') &&
    isRecord(value.headers) &&
    Object.values(value.headers).every(
      (header) => typeof header === 'string',
    ) &&
    (value.query === undefined ||
      (isRecord(value.query) &&
        Object.values(value.query).every(
          (entry) =>
            entry === null ||
            typeof entry === 'string' ||
            (Array.isArray(entry) &&
              entry.every((part: unknown) => typeof part === 'string')),
        )))
  );
}
type WorkerClientConfig = Pick<
  S3ClientConfig,
  'endpoint' | 'region' | 'credentials' | 'forcePathStyle'
>;
const responseLimit = 1_048_576;
const requestLimit = 67_108_864;

class TransportError extends Error {
  constructor(message = 'Worker storage transport failed') {
    super(message);
  }
}

interface Operation {
  readonly cancellation: AbortController;
  readonly closed: Promise<void>;
  readonly resolve: () => void;
  readonly reject: (error: Error) => void;
  readonly attempts: Set<Exchange>;
  started: boolean;
  sealed: boolean;
  unknown: boolean;
  finished: boolean;
  detach?: () => void;
}

interface Exchange {
  request?: ClientRequest;
  response?: IncomingMessage;
  body?: Transform;
  requestClosed: boolean;
  responseClosed: boolean;
  failed: boolean;
}

/** Worker-owned artifact control/Buffer transport ONLY, not GET media streams.
 * observe(command) synchronously arms authority before send(command). The exact
 * command is single-use; ALS propagates its identity across SDK async work.
 * SDK settlement seals acquisition but is NEVER proof of transport close.
 * Missing instrumentation is permanently unknown, never successful zero-I/O.
 * No provider/bootstrap hooks: future worker owner MUST await close(), with an
 * external watchdog retaining ownership if native I/O/close never settles. */
export class WorkerStorageTransport {
  private readonly context = new AsyncLocalStorage<Operation>();
  private readonly commands = new WeakMap<ArtifactStorageCommand, Operation>();
  private readonly active = new Set<Operation>();
  private readonly httpAgent: Agent;
  private readonly httpsAgent: SecureAgent;
  private readonly client: S3Client;
  private stopping = false;
  private uncertain = false;
  private closing?: Promise<void>;

  constructor(
    config: WorkerClientConfig,
    private readonly concurrency = 1,
  ) {
    if (
      !Number.isSafeInteger(concurrency) ||
      concurrency < 1 ||
      concurrency > 50
    )
      throw new TransportError();
    const pool = {
      keepAlive: true,
      maxSockets: concurrency,
      maxTotalSockets: concurrency,
      maxFreeSockets: concurrency,
    };
    this.httpAgent = new Agent(pool);
    this.httpsAgent = new SecureAgent(pool);
    // Deliberately narrow construction: caller cannot replace the handler,
    // retry strategy, middleware cache, auth scheme or redirect behavior.
    const handler: Handler = {
      handle: (wire: unknown) => this.handle(wire),
      destroy: () => this.cancel(),
      updateHttpClientConfig: () => {
        /* Immutable worker-owned policy. */
      },
      httpHandlerConfigs: () => ({}),
    };
    this.client = new S3Client({
      endpoint: config.endpoint,
      region: config.region,
      credentials: config.credentials,
      forcePathStyle: config.forcePathStyle,
      maxAttempts: 1,
      followRegionRedirects: false,
      cacheMiddleware: false,
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
      requestHandler: handler,
    });
  }

  observe(command: ArtifactStorageCommand): Promise<void> {
    if (
      this.stopping ||
      this.commands.has(command) ||
      this.active.size >= this.concurrency
    ) {
      return Promise.reject(
        new TransportError('Worker storage command not instrumented'),
      );
    }
    let resolve!: () => void;
    let reject!: (error: Error) => void;
    const closed = new Promise<void>((yes, no) => {
      resolve = yes;
      reject = no;
    });
    const operation: Operation = {
      cancellation: new AbortController(),
      closed,
      resolve,
      reject,
      attempts: new Set(),
      started: false,
      sealed: false,
      unknown: false,
      finished: false,
    };
    // Own rejections immediately even if the caller delays joining observe.
    void this.guardObservation(operation);
    this.commands.set(command, operation);
    this.active.add(operation);
    return closed;
  }

  async send(
    command: ArtifactStorageCommand,
    options: { abortSignal: AbortSignal },
  ): Promise<ServiceOutputTypes> {
    const operation = this.commands.get(command);
    if (!operation || operation.started || this.stopping)
      throw new TransportError('Worker storage command not instrumented');
    operation.started = true;
    const abort = () => operation.cancellation.abort();
    options.abortSignal.addEventListener('abort', abort, { once: true });
    if (options.abortSignal.aborted) abort();
    try {
      return await this.context.run(
        operation,
        async () =>
          await this.client.send(command, {
            abortSignal: operation.cancellation.signal,
          }),
      );
    } catch {
      operation.cancellation.abort();
      throw new TransportError();
    } finally {
      // SDK may settle at response headers, while the actual response is still
      // live. Cancellation must remain connected until BOTH native closes.
      operation.detach = () =>
        options.abortSignal.removeEventListener('abort', abort);
      operation.sealed = true;
      if (!operation.attempts.size) this.unknown(operation);
      this.finish(operation);
    }
  }

  /** Stops intake synchronously. Joins SDK acquisition AND actual exchange
   * closes before destroying only these private pools. Unknown close rejects;
   * never use this rejection as permission to release/rebind/cleanup a writer. */
  close(): Promise<void> {
    this.stopping = true;
    this.cancel();
    return (this.closing ??= this.drain());
  }

  private async drain(): Promise<void> {
    const observations = [...this.active].map((operation) => operation.closed);
    const outcomes = await Promise.allSettled(observations);
    this.httpAgent.destroy();
    this.httpsAgent.destroy();
    this.client.destroy();
    if (
      this.uncertain ||
      outcomes.some((outcome) => outcome.status === 'rejected')
    ) {
      throw new TransportError('Worker storage command not instrumented');
    }
  }

  private cancel(): void {
    for (const operation of this.active) {
      operation.cancellation.abort();
      // Armed but never sent: refuse proof, no future send is admitted.
      if (!operation.started) {
        operation.sealed = true;
        this.unknown(operation);
        this.finish(operation);
      }
    }
  }

  private async guardObservation(operation: Operation): Promise<void> {
    try {
      await operation.closed;
    } catch {
      operation.cancellation.abort();
    }
  }

  private unknown(operation: Operation): void {
    operation.unknown = true;
    this.uncertain = true;
    operation.cancellation.abort();
  }

  private finish(operation: Operation): void {
    if (operation.finished || !operation.sealed) return;
    if (
      [...operation.attempts].some(
        (exchange) =>
          !exchange.requestClosed ||
          (exchange.response ? !exchange.responseClosed : !exchange.failed),
      )
    )
      return;
    operation.finished = true;
    operation.detach?.();
    this.active.delete(operation);
    if (operation.unknown)
      operation.reject(
        new TransportError('Worker storage command not instrumented'),
      );
    else operation.resolve();
  }

  private async handle(wire: unknown): Promise<WireResult> {
    const operation = this.context.getStore();
    if (
      !operation ||
      operation.sealed ||
      this.stopping ||
      operation.attempts.size
    ) {
      if (operation) this.unknown(operation);
      throw new TransportError('Worker storage command not instrumented');
    }
    if (!isWireRequest(wire)) {
      this.unknown(operation);
      throw new TransportError();
    }
    // This handler accepts only bounded static request bodies used by artifact
    // commands. No arbitrary Readable producer or unchecked SDK stream lifetime.
    const body: unknown = wire.body;
    if (
      (body !== undefined &&
        body !== null &&
        typeof body !== 'string' &&
        !Buffer.isBuffer(body) &&
        !(body instanceof Uint8Array)) ||
      (typeof body === 'string'
        ? Buffer.byteLength(body)
        : body instanceof Uint8Array
          ? body.byteLength
          : 0) > requestLimit ||
      !['http:', 'https:'].includes(wire.protocol) ||
      !['HEAD', 'POST', 'PUT', 'DELETE'].includes(wire.method)
    ) {
      this.unknown(operation);
      throw new TransportError();
    }
    const exchange: Exchange = {
      requestClosed: false,
      responseClosed: false,
      failed: false,
    };
    operation.attempts.add(exchange); // BEFORE request construction/network/body.
    return await new Promise<WireResult>((resolve, reject) => {
      const fail = () => {
        exchange.failed = true;
        exchange.body?.destroy(new TransportError());
        exchange.response?.destroy();
        exchange.request?.destroy();
        reject(new TransportError());
        this.finish(operation);
      };
      const signal = operation.cancellation.signal;
      signal.addEventListener('abort', fail, { once: true });
      try {
        const query: string[] = [];
        const escape = (value: string): string =>
          encodeURIComponent(value).replace(
            /[!'()*]/g,
            (character) =>
              `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
          );
        const parameters = wire.query ?? {};
        for (const key of Object.keys(parameters).sort()) {
          const value = parameters[key];
          if (Array.isArray(value))
            for (const entry of value)
              query.push(`${escape(key)}=${escape(entry)}`);
          else
            query.push(
              value === null ? escape(key) : `${escape(key)}=${escape(value)}`,
            );
        }
        // RFC3986, preserves repeated-value order and null bare keys, matching
        // the installed Smithy wire serializer (not form-urlencoded '+' rules).
        const encoded = query.join('&');
        const req = (wire.protocol === 'https:' ? secureRequest : request)({
          protocol: wire.protocol,
          hostname: wire.hostname.replace(/^\[|\]$/g, ''),
          port: wire.port,
          method: wire.method,
          path: `${wire.path}${encoded ? `?${encoded}` : ''}`,
          headers: wire.headers,
          agent: wire.protocol === 'https:' ? this.httpsAgent : this.httpAgent,
        });
        exchange.request = req;
        // Native events are asynchronous; listeners are attached in the same
        // synchronous turn as request(), before end() can hand over body bytes.
        req.on('error', fail);
        req.once('close', () => {
          exchange.requestClosed = true;
          if (!exchange.response) {
            exchange.failed = true;
            reject(new TransportError());
          }
          if (exchange.responseClosed || !exchange.response)
            signal.removeEventListener('abort', fail);
          this.finish(operation);
        });
        req.once('response', (res) => {
          exchange.response = res;
          // Record response before exposing it or permitting data consumption.
          res.once('close', () => {
            exchange.responseClosed = true;
            if (exchange.requestClosed)
              signal.removeEventListener('abort', fail);
            this.finish(operation);
          });
          res.on('error', fail);
          let received = 0;
          const bounded = new Transform({
            transform(chunk: Buffer, _encoding, callback) {
              received += chunk.length;
              if (received > responseLimit) callback(new TransportError());
              else callback(null, chunk);
            },
          });
          exchange.body = bounded;
          bounded.on('error', fail);
          res.once('aborted', () => {
            bounded.destroy(new TransportError());
            fail();
          });
          const headers: Record<string, string> = {};
          for (const [key, value] of Object.entries(res.headers)) {
            if (value !== undefined)
              headers[key] = Array.isArray(value)
                ? value.join(',')
                : String(value);
          }
          if (signal.aborted || this.stopping) {
            bounded.destroy();
            fail();
            return;
          }
          res.pipe(bounded); // Native streaming backpressure; never collect here.
          resolve({
            response: {
              statusCode: res.statusCode ?? -1,
              reason: res.statusMessage,
              headers,
              body: bounded,
            },
          });
        });
        req.once('upgrade', (res, socket) => {
          exchange.response = res;
          res.once('close', () => {
            exchange.responseClosed = true;
            this.finish(operation);
          });
          res.on('error', fail);
          this.unknown(operation);
          socket.destroy();
          fail();
        });
        if (signal.aborted || this.stopping) {
          fail();
          return;
        }
        req.end(body === undefined || body === null ? undefined : body);
      } catch {
        // Constructor may have partially acquired native resources. No invented
        // close if it threw before exposing ClientRequest to this owner.
        if (!exchange.request) {
          this.unknown(operation);
          operation.attempts.delete(exchange);
          signal.removeEventListener('abort', fail);
        }
        fail();
      }
    });
  }
}
