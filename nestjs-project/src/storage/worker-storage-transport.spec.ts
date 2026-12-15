import { EventEmitter } from 'node:events';
import { request, type ClientRequest, type IncomingMessage } from 'node:http';
import { request as secureRequest } from 'node:https';
import { PassThrough } from 'node:stream';
import { HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { WorkerStorageTransport } from './worker-storage-transport';

jest.mock('node:http', () => ({
  ...jest.requireActual<typeof import('node:http')>('node:http'),
  request: jest.fn(),
}));
jest.mock('node:https', () => ({
  ...jest.requireActual<typeof import('node:https')>('node:https'),
  request: jest.fn(),
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((yes) => {
    resolve = yes;
  });
  return { promise, resolve };
}

// Kernel boundary only. No real sockets, timers, storage or file writes.
class FakeRequest extends EventEmitter {
  writableFinished = false;
  destroyed = false;
  readonly end = jest.fn(() => {
    this.writableFinished = true;
    return this;
  });
  readonly destroy = jest.fn(() => {
    this.destroyed = true;
    return this;
  });
  readonly setTimeout = jest.fn(() => this);
}

class FakeResponse extends PassThrough {
  statusCode = 200;
  statusMessage = 'OK';
  headers = { 'content-length': '0', etag: 'opaque' };
  constructor() {
    super({ emitClose: false, autoDestroy: false });
  }
}

describe('WorkerStorageTransport (SOURCE OFFLINE; tests NOT RUN)', () => {
  function fixture(concurrency = 1, endpoint = 'http://minio:9000') {
    const created = deferred<FakeRequest>();
    const requests: FakeRequest[] = [];
    const capture = () => {
      const req = new FakeRequest();
      requests.push(req);
      created.resolve(req);
      return req as unknown as ClientRequest;
    };
    jest.mocked(request).mockImplementation(capture);
    jest.mocked(secureRequest).mockImplementation(capture);
    const transport = new WorkerStorageTransport(
      {
        endpoint,
        region: 'us-east-1',
        credentials: { accessKeyId: 'offline', secretAccessKey: 'offline' },
        forcePathStyle: true,
      },
      concurrency,
    );
    const command = () =>
      new HeadObjectCommand({ Bucket: 'private', Key: 'artifact' });
    return { transport, command, created, requests };
  }

  function respond(req: FakeRequest) {
    const res = new FakeResponse();
    req.emit('response', res as unknown as IncomingMessage);
    // HEAD has an empty body; EOF lets SDK deserialization finish, not native close.
    res.end();
    return res;
  }

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it('should refuse an unarmed command without reaching the SDK or network', async () => {
    const f = fixture();
    await expect(
      f.transport.send(f.command(), {
        abortSignal: new AbortController().signal,
      }),
    ).rejects.toThrow('not instrumented');
    expect(request).not.toHaveBeenCalled();
    await f.transport.close();
  });

  it('should arm listeners before body/end, preserve maxAttempts=1 and not infer closure from SDK settlement', async () => {
    const f = fixture();
    const command = f.command();
    let closed = false;
    const closure = f.transport.observe(command);
    const noted = closure.then(() => {
      closed = true;
    });
    const sent = f.transport.send(command, {
      abortSignal: new AbortController().signal,
    });
    const req = await f.created.promise;
    expect(req.listenerCount('close')).toBeGreaterThan(0);
    expect(req.listenerCount('response')).toBeGreaterThan(0);
    expect(req.end).toHaveBeenCalledTimes(1);
    const res = respond(req);
    await sent;
    expect(closed).toBe(false);
    req.emit('close');
    await Promise.resolve();
    expect(closed).toBe(false);
    res.emit('close');
    await noted;
    // Neither operation-close proof requires closing the shared keepalive socket.
    expect(req.destroy).not.toHaveBeenCalled();
    await f.transport.close();
  });

  it('should wait for request close after an error before connect, not error/destroy alone', async () => {
    const f = fixture();
    const command = f.command();
    let closed = false;
    const closure = f.transport.observe(command).then(() => {
      closed = true;
    });
    const sent = f.transport.send(command, {
      abortSignal: new AbortController().signal,
    });
    const rejected = expect(sent).rejects.toThrow(
      'Worker storage transport failed',
    );
    const req = await f.created.promise;
    req.emit(
      'error',
      new Error('secret endpoint and credentials must not escape'),
    );
    await rejected;
    expect(closed).toBe(false);
    req.emit('close');
    await closure;
    expect(f.requests).toHaveLength(1);
    await f.transport.close();
  });

  it('should require request close even when the response closed first', async () => {
    const f = fixture(1, 'https://storage.invalid');
    const command = f.command();
    let closed = false;
    const closure = f.transport.observe(command).then(() => {
      closed = true;
    });
    const sent = f.transport.send(command, {
      abortSignal: new AbortController().signal,
    });
    const req = await f.created.promise;
    const res = respond(req);
    await sent;
    res.emit('close');
    await Promise.resolve();
    expect(closed).toBe(false);
    req.emit('close');
    await closure;
    expect(secureRequest).toHaveBeenCalled();
    await f.transport.close();
  });

  it('should cancel a late response and wait for both closes after cancellation', async () => {
    const f = fixture();
    const command = f.command();
    const controller = new AbortController();
    let closed = false;
    const closure = f.transport.observe(command).then(() => {
      closed = true;
    });
    const sent = f.transport.send(command, { abortSignal: controller.signal });
    const rejected = expect(sent).rejects.toThrow();
    const req = await f.created.promise;
    controller.abort();
    await rejected;
    const res = respond(req);
    expect(req.destroy).toHaveBeenCalled();
    expect(res.destroyed).toBe(true);
    req.emit('close');
    await Promise.resolve();
    expect(closed).toBe(false);
    res.emit('close');
    await closure;
    await f.transport.close();
  });

  it('should reject missing instrumentation on SDK pre-send failure, never invent a close', async () => {
    const f = fixture();
    jest.spyOn(S3Client.prototype, 'send').mockImplementationOnce(() => {
      throw new Error('pre-send');
    });
    const command = f.command();
    const closure = expect(f.transport.observe(command)).rejects.toThrow(
      'not instrumented',
    );
    await expect(
      f.transport.send(command, { abortSignal: new AbortController().signal }),
    ).rejects.toThrow();
    await closure;
    expect(request).not.toHaveBeenCalled();
    await expect(f.transport.close()).rejects.toThrow('not instrumented');
  });

  it('should isolate concurrent command observers despite reversed close order and pooled reuse', async () => {
    const f = fixture(2);
    const a = f.command();
    const b = f.command();
    let aClosed = false;
    const aClosure = f.transport.observe(a).then(() => {
      aClosed = true;
    });
    const bClosure = f.transport.observe(b);
    const aSent = f.transport.send(a, {
      abortSignal: new AbortController().signal,
    });
    const aReq = await f.created.promise;
    const aRes = respond(aReq);
    await aSent;
    // A SDK-settled command still occupies its slot until transport closes.
    const bSent = f.transport.send(b, {
      abortSignal: new AbortController().signal,
    });
    const bReady = deferred<FakeRequest>();
    jest.mocked(request).mockImplementationOnce(() => {
      const req = new FakeRequest();
      bReady.resolve(req);
      return req as unknown as ClientRequest;
    });
    const bReq = await bReady.promise;
    const bRes = respond(bReq);
    await bSent;
    bRes.emit('close');
    bReq.emit('close');
    await bClosure;
    expect(aClosed).toBe(false);
    aReq.emit('close');
    aRes.emit('close');
    await aClosure;
    await f.transport.close();
  });

  it('should stop intake, cancel writers and keep shutdown pending until their actual closes', async () => {
    const f = fixture();
    const command = f.command();
    const closure = f.transport.observe(command);
    const sent = f.transport.send(command, {
      abortSignal: new AbortController().signal,
    });
    const rejected = expect(sent).rejects.toThrow();
    const req = await f.created.promise;
    let stopped = false;
    const closing = f.transport.close().then(() => {
      stopped = true;
    });
    await rejected;
    expect(stopped).toBe(false);
    expect(req.destroy).toHaveBeenCalled();
    req.emit('close');
    await closure;
    await closing;
    expect(stopped).toBe(true);
    await expect(f.transport.observe(f.command())).rejects.toThrow();
  });

  it('should retain cancellation after SDK header settlement while the response is still live', async () => {
    const f = fixture();
    const command = f.command();
    const controller = new AbortController();
    const closure = f.transport.observe(command);
    const sent = f.transport.send(command, { abortSignal: controller.signal });
    const req = await f.created.promise;
    const res = respond(req);
    await sent;
    controller.abort();
    expect(req.destroy).toHaveBeenCalled();
    expect(res.destroyed).toBe(true);
    req.emit('close');
    res.emit('close');
    await closure;
    await f.transport.close();
  });

  it('should not admit another writer in concurrency one until BOTH closes, then reuse only the owned pool', async () => {
    const f = fixture();
    const first = f.command();
    const closure = f.transport.observe(first);
    const sent = f.transport.send(first, {
      abortSignal: new AbortController().signal,
    });
    const req = await f.created.promise;
    const res = respond(req);
    await sent;
    const firstOptions: unknown = jest.mocked(request).mock.calls[0]?.[0];
    if (
      typeof firstOptions !== 'object' ||
      firstOptions === null ||
      !('agent' in firstOptions)
    ) {
      throw new Error('Expected HTTP request options with an owned agent');
    }
    const agent = firstOptions.agent;
    expect(agent).toBeDefined();
    await expect(f.transport.observe(f.command())).rejects.toThrow();
    req.emit('close');
    res.emit('close');
    await closure;
    const second = f.command();
    const secondClosure = f.transport.observe(second);
    const ready = deferred<FakeRequest>();
    jest.mocked(request).mockImplementationOnce(() => {
      const next = new FakeRequest();
      ready.resolve(next);
      return next as unknown as ClientRequest;
    });
    const secondSent = f.transport.send(second, {
      abortSignal: new AbortController().signal,
    });
    const next = await ready.promise;
    const nextRes = respond(next);
    await secondSent;
    expect(jest.mocked(request).mock.calls[1]?.[0]).toMatchObject({ agent });
    next.emit('close');
    nextRes.emit('close');
    await secondClosure;
    await f.transport.close();
  });

  it('should refuse late SDK acquisition after shutdown without inventing instrumentation', async () => {
    const credentials = deferred<{
      accessKeyId: string;
      secretAccessKey: string;
    }>();
    const transport = new WorkerStorageTransport({
      endpoint: 'http://minio:9000',
      region: 'us-east-1',
      credentials: async () => await credentials.promise,
      forcePathStyle: true,
    });
    const command = new HeadObjectCommand({
      Bucket: 'private',
      Key: 'artifact',
    });
    const closure = expect(transport.observe(command)).rejects.toThrow(
      'not instrumented',
    );
    const sent = expect(
      transport.send(command, { abortSignal: new AbortController().signal }),
    ).rejects.toThrow();
    const closing = expect(transport.close()).rejects.toThrow(
      'not instrumented',
    );
    credentials.resolve({ accessKeyId: 'offline', secretAccessKey: 'offline' });
    await sent;
    await closure;
    await closing;
    expect(request).not.toHaveBeenCalled();
  });

  it('should arm before end can synchronously expose a response or request failure', async () => {
    const f = fixture();
    const ready = deferred<FakeRequest>();
    jest.mocked(request).mockImplementationOnce(() => {
      const req = new FakeRequest();
      req.end.mockImplementationOnce(() => {
        expect(req.listenerCount('close')).toBeGreaterThan(0);
        expect(req.listenerCount('response')).toBeGreaterThan(0);
        req.emit('error', new Error('kernel failure'));
        ready.resolve(req);
        return req;
      });
      return req as unknown as ClientRequest;
    });
    const command = f.command();
    const closure = f.transport.observe(command);
    const sent = expect(
      f.transport.send(command, { abortSignal: new AbortController().signal }),
    ).rejects.toThrow();
    const req = await ready.promise;
    await sent;
    req.emit('close');
    await closure;
    await f.transport.close();
  });
});
