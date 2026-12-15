import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, open, realpath, type FileHandle } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { GetObjectCommand, type S3Client } from '@aws-sdk/client-s3';
import {
  WorkerSourceTransfer,
  assertCurrentSourceTransferReceipt,
  type SourceTransferPermit,
  type SourceWriterRegistration,
} from './worker-source-transfer';

jest.mock('node:fs/promises', () => ({
  open: jest.fn(),
  lstat: jest.fn(),
  realpath: jest.fn(),
}));

describe('WorkerSourceTransfer', () => {
  const cwd = '/scratch/video/g1/f2-token';
  const bytes = Buffer.from('source bytes');
  const metadata = {
    'video-id': 'video',
    'session-id': 'session',
    generation: '1',
    'declared-size': String(bytes.length),
  };

  function fixture(
    body: Readable = Readable.from([bytes], { objectMode: false }),
  ) {
    const signal = new AbortController();
    const check = jest.fn((): Promise<void> => Promise.resolve(undefined));
    const record = jest.fn((): Promise<void> => Promise.resolve(undefined));
    const registration: SourceWriterRegistration = { check, record };
    const register = jest.fn(() => Promise.resolve(registration));
    const permit: SourceTransferPermit = { register };
    const writes: Buffer[] = [];
    const write = jest.fn((buffer: Buffer, offset: number, length: number) => {
      const bytesWritten = Math.min(3, length);
      writes.push(Buffer.from(buffer.subarray(offset, offset + bytesWritten)));
      return Promise.resolve({ buffer, bytesWritten });
    });
    const close = jest.fn((): Promise<void> => Promise.resolve(undefined));
    jest.mocked(lstat).mockResolvedValue({
      isDirectory: () => true,
      isSymbolicLink: () => false,
      uid: process.getuid?.(),
      mode: 0o700,
    } as Awaited<ReturnType<typeof lstat>>);
    jest.mocked(realpath).mockResolvedValue(cwd);
    jest.mocked(open).mockResolvedValue({
      stat: (options?: { bigint?: boolean }) =>
        Promise.resolve(
          options?.bigint
            ? {
                isFile: () => true,
                nlink: 1n,
                size: BigInt(
                  writes.reduce((total, chunk) => total + chunk.length, 0),
                ),
                uid: BigInt(process.getuid!()),
                mode: 0o600n,
                dev: 1n,
                ino: 2n,
                mtimeNs: 3n,
                ctimeNs: 4n,
              }
            : {
                isFile: () => true,
                nlink: 1,
                size: 0,
                uid: process.getuid?.(),
                mode: 0o600,
              },
        ),
      write,
      close,
    } as unknown as FileHandle);
    const send = jest
      .fn<
        Promise<{
          Body: Readable;
          ContentLength: number;
          ETag: string;
          Metadata: Record<string, string>;
          $metadata: { httpStatusCode: number };
        }>,
        [GetObjectCommand, { abortSignal: AbortSignal }]
      >()
      .mockResolvedValue({
        Body: body,
        ContentLength: bytes.length,
        ETag: 'opaque-etag',
        Metadata: metadata,
        $metadata: { httpStatusCode: 200 },
      });
    const transfer = new WorkerSourceTransfer(
      { send } as unknown as S3Client,
      'private',
    );
    const request = {
      cwd,
      key: 'original/video/g1',
      etag: 'opaque-etag',
      metadata: { ...metadata },
      expectedBytes: BigInt(bytes.length),
      reservedBytes: BigInt(bytes.length),
      deadline: Date.now() + 90_000,
      signal: signal.signal,
    };
    return {
      transfer,
      request,
      permit,
      register,
      check,
      record,
      send,
      write,
      close,
      writes,
      body,
      signal,
    };
  }

  afterEach(() => {
    jest.resetAllMocks();
    jest.useRealTimers();
  });

  it('should register durably before I/O, stream short writes and record only after both closes', async () => {
    const f = fixture();
    f.register.mockImplementationOnce(() => {
      expect(open).not.toHaveBeenCalled();
      expect(f.send).not.toHaveBeenCalled();
      return Promise.resolve({ check: f.check, record: f.record });
    });
    f.record.mockImplementationOnce(() => {
      expect(f.close).toHaveBeenCalledTimes(1);
      expect(f.body.closed).toBe(true);
      return Promise.resolve();
    });
    const result = await f.transfer.download(f.request, f.permit);
    expect(Buffer.concat(f.writes)).toEqual(bytes);
    expect(result).toEqual({
      path: `${cwd}/input.media`,
      bytes: BigInt(bytes.length),
      md5: createHash('md5').update(bytes).digest('base64'),
      sha256: createHash('sha256').update(bytes).digest('hex'),
      identity: {
        dev: 1n,
        ino: 2n,
        size: BigInt(bytes.length),
        mtimeNs: 3n,
        ctimeNs: 4n,
      },
    });
    expect(open).toHaveBeenCalledWith(
      `${cwd}/input.media`,
      constants.O_CREAT |
        constants.O_EXCL |
        constants.O_WRONLY |
        constants.O_NOFOLLOW,
      0o600,
    );
    const command = f.send.mock.calls[0]?.[0];
    expect(command).toBeInstanceOf(GetObjectCommand);
    expect(command.input).toMatchObject({
      Bucket: 'private',
      Key: f.request.key,
      IfMatch: 'opaque-etag',
    });
    expect(f.record).toHaveBeenCalledWith({
      writtenBytes: BigInt(bytes.length),
      localClosed: true,
      sourceClosed: true,
      complete: true,
    });
  });

  it('should authenticate incremental original SHA only for the exact issued execution receipt and current permit', async () => {
    const f = fixture();
    const claim = {
      payload: {
        version: 1 as const,
        videoId: '11111111-1111-4111-8111-111111111111',
        outboxId: '22222222-2222-4222-8222-222222222222',
        generation: 1,
        originalKey: f.request.key,
      },
      fence: '2',
      attempt: 1,
    };
    f.request.metadata['video-id'] = claim.payload.videoId;
    // The response must carry the same trusted completed-original identity.
    f.send.mockImplementation(() =>
      Promise.resolve({
        Body: f.body,
        ContentLength: bytes.length,
        ETag: f.request.etag,
        Metadata: f.request.metadata,
        $metadata: { httpStatusCode: 200 },
      }),
    );
    const receipt = await f.transfer.download(
      { ...f.request, execution: claim },
      f.permit,
    );
    await expect(
      assertCurrentSourceTransferReceipt(receipt, f.permit, claim),
    ).resolves.toMatchObject({
      receipt,
      sessionId: 'session',
      cwd,
    });
    for (const forged of [
      { ...receipt },
      { ...receipt, sha256: 'a'.repeat(64) },
      new Proxy(receipt, {}),
      { sha256: 'a'.repeat(64) },
    ]) {
      await expect(
        assertCurrentSourceTransferReceipt(forged, f.permit, claim),
      ).rejects.toThrow();
    }
    await expect(
      assertCurrentSourceTransferReceipt(
        receipt,
        { register: f.register },
        claim,
      ),
    ).rejects.toThrow();
    await expect(
      assertCurrentSourceTransferReceipt(receipt, f.permit, {
        ...claim,
        attempt: 2,
      }),
    ).rejects.toThrow();
    await expect(
      assertCurrentSourceTransferReceipt(receipt, f.permit, {
        ...claim,
        fence: '3',
      }),
    ).rejects.toThrow();
    f.check.mockRejectedValue(new Error('revoked'));
    await expect(
      assertCurrentSourceTransferReceipt(receipt, f.permit, claim),
    ).rejects.toThrow();
  });

  it('should not promote an unbound legacy download into execution proof', async () => {
    const f = fixture();
    const receipt = await f.transfer.download(f.request, f.permit);
    await expect(
      assertCurrentSourceTransferReceipt(receipt, f.permit, {
        payload: {
          version: 1,
          videoId: '11111111-1111-4111-8111-111111111111',
          outboxId: '22222222-2222-4222-8222-222222222222',
          generation: 1,
          originalKey: f.request.key,
        },
        fence: '2',
        attempt: 1,
      }),
    ).rejects.toThrow();
  });

  it.each([
    0n,
    -1n,
    BigInt(bytes.length - 1),
    BigInt(Number.MAX_SAFE_INTEGER) + 1n,
  ])(
    'should reject an invalid or insufficient finite reservation %s before registration or I/O',
    async (reservedBytes) => {
      const f = fixture();
      await expect(
        f.transfer.download({ ...f.request, reservedBytes }, f.permit),
      ).rejects.toThrow();
      expect(f.register).not.toHaveBeenCalled();
      expect(open).not.toHaveBeenCalled();
      expect(f.send).not.toHaveBeenCalled();
    },
  );

  it('should not start I/O when durable registration fails', async () => {
    const f = fixture();
    f.register.mockRejectedValueOnce(new Error('database unavailable'));
    await expect(f.transfer.download(f.request, f.permit)).rejects.toThrow(
      'Source transfer failed',
    );
    expect(open).not.toHaveBeenCalled();
    expect(f.send).not.toHaveBeenCalled();
  });

  it('should refuse an existing destination without truncation or sending GET', async () => {
    const f = fixture();
    jest
      .mocked(open)
      .mockRejectedValueOnce(
        Object.assign(new Error('exists'), { code: 'EEXIST' }),
      );
    await expect(f.transfer.download(f.request, f.permit)).rejects.toThrow();
    expect(f.send).not.toHaveBeenCalled();
    expect(f.write).not.toHaveBeenCalled();
    expect(f.close).not.toHaveBeenCalled();
    expect(f.record).toHaveBeenCalledWith(
      expect.objectContaining({ complete: false }),
    );
  });

  it('should reject a symlinked workspace before opening or downloading', async () => {
    const f = fixture();
    jest.mocked(realpath).mockResolvedValueOnce('/different');
    await expect(f.transfer.download(f.request, f.permit)).rejects.toThrow();
    expect(open).not.toHaveBeenCalled();
    expect(f.send).not.toHaveBeenCalled();
  });

  it.each(['length', 'etag', 'metadata', 'partial'] as const)(
    'should destroy and await the source without any write on %s mismatch',
    async (kind) => {
      const f = fixture();
      const response = await f.send(
        new GetObjectCommand({ Bucket: 'private', Key: f.request.key }),
        { abortSignal: f.signal.signal },
      );
      if (kind === 'length') response.ContentLength++;
      if (kind === 'etag') response.ETag = 'other';
      if (kind === 'metadata')
        response.Metadata = { ...metadata, generation: '2' };
      if (kind === 'partial') response.$metadata.httpStatusCode = 206;
      f.send.mockResolvedValueOnce(response);
      await expect(f.transfer.download(f.request, f.permit)).rejects.toThrow();
      expect(f.write).not.toHaveBeenCalled();
      expect(f.body.closed).toBe(true);
      expect(f.record).toHaveBeenCalledWith(
        expect.objectContaining({
          complete: false,
          localClosed: true,
          sourceClosed: true,
        }),
      );
    },
  );

  it('should reject an oversized chunk BEFORE writing any part of that chunk', async () => {
    const f = fixture(
      Readable.from([Buffer.alloc(bytes.length + 1)], { objectMode: false }),
    );
    await expect(f.transfer.download(f.request, f.permit)).rejects.toThrow();
    expect(f.write).not.toHaveBeenCalled();
    expect(f.record).toHaveBeenCalledWith(
      expect.objectContaining({ writtenBytes: 0n, complete: false }),
    );
  });

  it('should reject a truncated stream, retain the partial file and never return an artifact', async () => {
    const f = fixture(
      Readable.from([bytes.subarray(0, 4)], { objectMode: false }),
    );
    await expect(f.transfer.download(f.request, f.permit)).rejects.toThrow();
    expect(Buffer.concat(f.writes)).toEqual(bytes.subarray(0, 4));
    expect(f.record).toHaveBeenCalledWith(
      expect.objectContaining({ writtenBytes: 4n, complete: false }),
    );
  });

  it.each(['abort', 'fence', 'deadline'] as const)(
    'should stop before the next write on %s and not mark the partial file complete',
    async (kind) => {
      jest.useFakeTimers();
      const f = fixture();
      f.write.mockImplementationOnce((buffer) => {
        if (kind === 'abort') f.signal.abort();
        if (kind === 'fence') f.check.mockRejectedValue(new Error('stale'));
        if (kind === 'deadline') jest.setSystemTime(f.request.deadline + 1);
        return Promise.resolve({ buffer, bytesWritten: 1 });
      });
      await expect(f.transfer.download(f.request, f.permit)).rejects.toThrow();
      expect(f.write).toHaveBeenCalledTimes(1);
      expect(f.record).toHaveBeenCalledWith(
        expect.objectContaining({ writtenBytes: 1n, complete: false }),
      );
    },
  );

  it.each([0, -1, 1.5, bytes.length + 1])(
    'should fail closed on invalid write progress %s',
    async (bytesWritten) => {
      const f = fixture();
      f.write.mockImplementationOnce((buffer) =>
        Promise.resolve({
          buffer,
          bytesWritten,
        }),
      );
      await expect(f.transfer.download(f.request, f.permit)).rejects.toThrow();
      expect(f.write).toHaveBeenCalledTimes(1);
      expect(f.record).toHaveBeenCalledWith(
        expect.objectContaining({ complete: false }),
      );
    },
  );

  it('should propagate ENOSPC as a sanitized failure without deleting partial data', async () => {
    const f = fixture();
    f.write.mockRejectedValueOnce(
      Object.assign(new Error('secret path'), { code: 'ENOSPC' }),
    );
    await expect(f.transfer.download(f.request, f.permit)).rejects.toThrow(
      'Source transfer failed',
    );
    expect(f.close).toHaveBeenCalledTimes(1);
    expect(f.record).toHaveBeenCalledWith(
      expect.objectContaining({ complete: false }),
    );
  });

  it('should record local close uncertainty and never return success on close failure', async () => {
    const f = fixture();
    f.close.mockRejectedValueOnce(new Error('close uncertain'));
    await expect(f.transfer.download(f.request, f.permit)).rejects.toThrow();
    expect(f.record).toHaveBeenCalledWith(
      expect.objectContaining({ localClosed: false, complete: false }),
    );
  });

  it('should capture final local identity from the owned handle before close, issuing only after settled close', async () => {
    const f = fixture();
    let closed = false;
    const stat = jest.fn((options?: { bigint?: boolean }) => {
      expect(closed).toBe(false);
      return Promise.resolve(
        options?.bigint
          ? {
              isFile: () => true,
              nlink: 1n,
              size: BigInt(bytes.length),
              uid: BigInt(process.getuid!()),
              mode: 0o600n,
              dev: 11n,
              ino: 22n,
              mtimeNs: 33n,
              ctimeNs: 44n,
            }
          : {
              isFile: () => true,
              nlink: 1,
              size: 0,
              uid: process.getuid!(),
              mode: 0o600,
            },
      );
    });
    f.close.mockImplementationOnce(() => {
      closed = true;
      return Promise.resolve();
    });
    jest.mocked(open).mockResolvedValueOnce({
      stat,
      write: f.write,
      close: f.close,
    } as unknown as FileHandle);
    const receipt = await f.transfer.download(f.request, f.permit);
    expect(closed).toBe(true);
    expect(stat).toHaveBeenLastCalledWith({ bigint: true });
    expect(receipt.identity).toEqual({
      dev: 11n,
      ino: 22n,
      size: BigInt(bytes.length),
      mtimeNs: 33n,
      ctimeNs: 44n,
    });
    expect(Object.isFrozen(receipt.identity)).toBe(true);
  });

  it('should not return an artifact if durable settlement fails', async () => {
    const f = fixture();
    f.record.mockRejectedValueOnce(new Error('database unavailable'));
    await expect(f.transfer.download(f.request, f.permit)).rejects.toThrow(
      'Source transfer failed',
    );
    expect(f.close).toHaveBeenCalledTimes(1);
    expect(f.body.closed).toBe(true);
  });

  it('should not return an artifact when durable settlement revokes the fence', async () => {
    const f = fixture();
    f.record.mockImplementationOnce(() => {
      expect(f.close).toHaveBeenCalledTimes(1);
      expect(f.body.closed).toBe(true);
      f.check.mockRejectedValue(new Error('stale fence after settlement'));
      return Promise.resolve();
    });
    await expect(f.transfer.download(f.request, f.permit)).rejects.toThrow(
      'Source transfer failed',
    );
    expect(f.record).toHaveBeenCalledTimes(1);
    // Recorded transfer observations are not permission to return under a stale fence.
    expect(f.record).toHaveBeenCalledWith(
      expect.objectContaining({
        localClosed: true,
        sourceClosed: true,
        complete: true,
      }),
    );
  });

  it('should retain ownership on abort until a blocked write AND local close settle', async () => {
    jest.useFakeTimers();
    const f = fixture();
    let finishWrite!: () => void;
    let finishClose!: () => void;
    f.write.mockImplementationOnce(
      (buffer) =>
        new Promise((resolve) => {
          finishWrite = () => resolve({ buffer, bytesWritten: 1 });
        }),
    );
    f.close.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finishClose = resolve;
        }),
    );
    let settled = false;
    const running = f.transfer.download(f.request, f.permit);
    const observed = running.then(
      () => {
        settled = true;
      },
      () => {
        settled = true;
      },
    );
    await jest.advanceTimersByTimeAsync(0);
    expect(f.write).toHaveBeenCalledTimes(1);
    f.signal.abort();
    await jest.advanceTimersByTimeAsync(0);
    expect(settled).toBe(false);
    expect(f.record).not.toHaveBeenCalled();
    finishWrite();
    await jest.advanceTimersByTimeAsync(0);
    expect(f.close).toHaveBeenCalledTimes(1);
    expect(f.record).not.toHaveBeenCalled();
    finishClose();
    await observed;
    expect(f.record).toHaveBeenCalledWith(
      expect.objectContaining({ localClosed: true, complete: false }),
    );
    expect(jest.getTimerCount()).toBe(0);
  });

  it('should apply backpressure instead of issuing overlapping writes', async () => {
    jest.useFakeTimers();
    const f = fixture();
    let finish!: () => void;
    f.write.mockImplementationOnce(
      (buffer) =>
        new Promise((resolve) => {
          finish = () => {
            f.writes.push(Buffer.from(bytes));
            resolve({ buffer, bytesWritten: bytes.length });
          };
        }),
    );
    const running = f.transfer.download(f.request, f.permit);
    await jest.advanceTimersByTimeAsync(0);
    expect(f.write).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    expect(f.write).toHaveBeenCalledTimes(1);
    finish();
    await running;
    expect(f.write).toHaveBeenCalledTimes(1);
  });

  it('should retain a late GET response after abort until its actual close', async () => {
    jest.useFakeTimers();
    const source = new Readable({
      read() {
        /* intentionally idle until abort */
      },
      destroy() {
        /* deliberately withhold close */
      },
    });
    const f = fixture(source);
    let respond!: () => void;
    f.send.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          respond = () =>
            resolve({
              Body: source,
              ContentLength: bytes.length,
              ETag: 'opaque-etag',
              Metadata: metadata,
              $metadata: { httpStatusCode: 200 },
            });
        }),
    );
    let settled = false;
    const observed = f.transfer.download(f.request, f.permit).then(
      () => {
        settled = true;
      },
      () => {
        settled = true;
      },
    );
    await jest.advanceTimersByTimeAsync(0);
    f.signal.abort();
    await jest.advanceTimersByTimeAsync(0);
    expect(settled).toBe(false);
    expect(f.close).not.toHaveBeenCalled();
    respond();
    await jest.advanceTimersByTimeAsync(0);
    expect(source.destroyed).toBe(true);
    expect(f.close).toHaveBeenCalledTimes(1);
    expect(f.record).not.toHaveBeenCalled();
    expect(settled).toBe(false);
    source.emit('close');
    await observed;
    expect(f.record).toHaveBeenCalledWith(
      expect.objectContaining({ sourceClosed: true, complete: false }),
    );
    expect(f.write).not.toHaveBeenCalled();
  });

  it('should close a handle acquired after cancellation without sending GET', async () => {
    jest.useFakeTimers();
    const f = fixture();
    const handle = await open('fixture', 0);
    jest.mocked(open).mockClear();
    let acquire!: () => void;
    jest.mocked(open).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          acquire = () => resolve(handle);
        }),
    );
    const running = f.transfer.download(f.request, f.permit);
    const observed = expect(running).rejects.toThrow('Source transfer failed');
    await jest.advanceTimersByTimeAsync(0);
    f.signal.abort();
    expect(f.close).not.toHaveBeenCalled();
    acquire();
    await observed;
    expect(f.close).toHaveBeenCalledTimes(1);
    expect(f.send).not.toHaveBeenCalled();
    expect(f.record).toHaveBeenCalledWith(
      expect.objectContaining({ localClosed: true, complete: false }),
    );
  });

  it('should snapshot identity and reservation before waiting for registration', async () => {
    const f = fixture();
    f.register.mockImplementationOnce(() => {
      f.request.key = 'different';
      f.request.metadata.generation = '9';
      f.request.reservedBytes = 1n;
      return Promise.resolve({ check: f.check, record: f.record });
    });
    await expect(
      f.transfer.download(f.request, f.permit),
    ).resolves.toMatchObject({ bytes: BigInt(bytes.length) });
    expect(f.send.mock.calls[0]?.[0].input.Key).toBe('original/video/g1');
  });

  it('should interrupt an idle response on lost fence and await close before recording failure', async () => {
    jest.useFakeTimers();
    const source = new Readable({
      read() {
        /* idle source */
      },
    });
    const f = fixture(source);
    const observed = expect(
      f.transfer.download(f.request, f.permit),
    ).rejects.toThrow();
    await jest.advanceTimersByTimeAsync(0);
    expect(f.send).toHaveBeenCalledTimes(1);
    f.check.mockRejectedValue(new Error('stale fence'));
    await jest.advanceTimersByTimeAsync(1_000);
    await observed;
    expect(source.closed).toBe(true);
    expect(f.record).toHaveBeenCalledWith(
      expect.objectContaining({
        complete: false,
        localClosed: true,
        sourceClosed: true,
      }),
    );
    expect(jest.getTimerCount()).toBe(0);
  });

  it('should retain uncertainty after SDK rejection without claiming a remote close', async () => {
    const f = fixture();
    f.send.mockRejectedValueOnce(new Error('secret endpoint'));
    await expect(f.transfer.download(f.request, f.permit)).rejects.toThrow(
      'Source transfer failed',
    );
    expect(f.record).toHaveBeenCalledWith({
      writtenBytes: 0n,
      localClosed: true,
      sourceClosed: false,
      complete: false,
    });
  });
});
