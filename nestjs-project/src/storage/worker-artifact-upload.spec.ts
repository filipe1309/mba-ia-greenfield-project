import { createHash } from 'node:crypto';
import { constants, type BigIntStats } from 'node:fs';
import { lstat, open, realpath, type FileHandle } from 'node:fs/promises';
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  HeadObjectCommand,
  UploadPartCommand,
  type S3Client,
} from '@aws-sdk/client-s3';
import { PHASE03_DEFAULTS } from '../config/phase03.constants';
import {
  assertCurrentArtifactUploadReceipt,
  assertFinalizationArtifactReceipt,
  WorkerArtifactUpload,
  type ArtifactUploadPermit,
  type ArtifactUploadRequest,
  type ArtifactWriterBinding,
  type ArtifactWriterRegistration,
  type ArtifactStorageCommand,
  type ArtifactStorageSender,
} from './worker-artifact-upload';

type ArtifactSend = ArtifactStorageSender['send'];

jest.mock('node:fs/promises', () => ({
  lstat: jest.fn(),
  open: jest.fn(),
  realpath: jest.fn(),
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

describe('WorkerArtifactUpload (offline source tests; no production permit)', () => {
  const cwd = '/scratch/video/g1/f2-attempt';
  const partSize = PHASE03_DEFAULTS.partSizeBytes;

  function fixture(size = 19) {
    const cancellation = new AbortController();
    const identity = { dev: 1n, ino: 2n, mtimeNs: 3n, ctimeNs: 4n };
    const info = (): BigIntStats =>
      ({
        ...identity,
        size: BigInt(size),
        nlink: 1n,
        uid: BigInt(process.getuid!()),
        mode: 0o600n,
        isFile: () => true,
      }) as BigIntStats;
    const stat = jest.fn(() => Promise.resolve(info()));
    const read = jest.fn(
      (buffer: Buffer, offset: number, length: number, position: number) => {
        const bytesRead = Math.min(length, 7, Math.max(0, size - position));
        buffer.fill(0x61, offset, offset + bytesRead);
        return Promise.resolve({ buffer, bytesRead });
      },
    );
    const close = jest.fn((): Promise<void> => Promise.resolve(undefined));
    jest.mocked(lstat).mockResolvedValue({
      isDirectory: () => true,
      isSymbolicLink: () => false,
      uid: process.getuid!(),
      mode: 0o700,
    } as Awaited<ReturnType<typeof lstat>>);
    jest.mocked(realpath).mockResolvedValue(cwd);
    jest
      .mocked(open)
      .mockResolvedValue({ stat, read, close } as unknown as FileHandle);
    const check = jest
      .fn<Promise<void>, [AbortSignal]>()
      .mockResolvedValue(undefined);
    const bindUpload = jest
      .fn<Promise<void>, [string]>()
      .mockResolvedValue(undefined);
    const record = jest.fn((): Promise<void> => Promise.resolve(undefined));
    const observe = jest
      .fn<Promise<void>, [ArtifactStorageCommand]>()
      .mockResolvedValue(undefined);
    const registration: ArtifactWriterRegistration = {
      check,
      bindUpload,
      record,
      observe,
    };
    const register = jest
      .fn<
        Promise<ArtifactWriterRegistration>,
        [Readonly<ArtifactWriterBinding>]
      >()
      .mockResolvedValue(registration);
    const permit: ArtifactUploadPermit = { register };
    let key = '';
    let metadata: Record<string, string> = {};
    let contentType = '';
    const send = jest.fn<ReturnType<ArtifactSend>, Parameters<ArtifactSend>>(
      (command) => {
        expect(observe).toHaveBeenLastCalledWith(command);
        if (command instanceof CreateMultipartUploadCommand) {
          key = command.input.Key!;
          metadata = { ...command.input.Metadata };
          contentType = command.input.ContentType!;
          return Promise.resolve({
            UploadId: 'upload',
            Key: key,
            Bucket: 'private',
            $metadata: { httpStatusCode: 200 },
          });
        }
        if (command instanceof UploadPartCommand)
          return Promise.resolve({
            ETag: `opaque-${command.input.PartNumber}`,
            $metadata: { httpStatusCode: 200 },
          });
        if (command instanceof CompleteMultipartUploadCommand)
          return Promise.resolve({
            ETag: 'opaque-final',
            Key: key,
            Bucket: 'private',
            $metadata: { httpStatusCode: 200 },
          });
        if (command instanceof HeadObjectCommand)
          return Promise.resolve({
            ETag: 'opaque-final',
            ContentLength: size,
            Metadata: metadata,
            ContentType: contentType,
            $metadata: { httpStatusCode: 200 },
          });
        return Promise.resolve({ $metadata: { httpStatusCode: 204 } });
      },
    );
    const request: ArtifactUploadRequest = {
      cwd,
      artifact: 'playback',
      videoId: '11111111-1111-4111-8111-111111111111',
      sessionId: '22222222-2222-4222-8222-222222222222',
      attemptId: '33333333-3333-4333-8333-333333333333',
      generation: 1,
      fence: '2',
      expectedBytes: BigInt(size),
      reservedBytes: BigInt(size),
      identity,
      signal: cancellation.signal,
      deadline: Date.now() + 90_000,
    };
    const uploader = new WorkerArtifactUpload(
      { send } as unknown as S3Client,
      'private',
    );
    const commands = () => send.mock.calls.map(([command]) => command);
    return {
      uploader,
      request,
      permit,
      register,
      registration,
      check,
      bindUpload,
      observe,
      record,
      read,
      stat,
      close,
      send,
      commands,
      cancellation,
      info,
    };
  }

  afterEach(() => {
    jest.resetAllMocks();
    jest.useRealTimers();
  });

  it('should register the immutable trusted path/key/cap before any I/O and return only a HEAD-verified receipt', async () => {
    const f = fixture();
    f.register.mockImplementationOnce(() => {
      expect(lstat).not.toHaveBeenCalled();
      expect(open).not.toHaveBeenCalled();
      expect(f.send).not.toHaveBeenCalled();
      return Promise.resolve(f.registration);
    });
    const receipt = await f.uploader.upload(f.request, f.permit);
    const binding = f.register.mock.calls[0]?.[0];
    expect(binding).toMatchObject({
      path: `${cwd}/playback.mp4`,
      expectedBytes: 19n,
      reservedBytes: 19n,
    });
    expect(receipt.key).toMatch(
      /^processed\/11111111-1111-4111-8111-111111111111\/g1\/f2\/33333333-3333-4333-8333-333333333333\/[0-9a-f-]{36}\/playback\.mp4$/,
    );
    expect(receipt).toMatchObject({
      bytes: 19n,
      etag: 'opaque-final',
      sha256: createHash('sha256')
        .update(Buffer.alloc(19, 0x61))
        .digest('base64'),
    });
    expect(Object.isFrozen(receipt)).toBe(true);
    expect(open).toHaveBeenCalledWith(
      `${cwd}/playback.mp4`,
      constants.O_RDONLY | constants.O_NOFOLLOW,
    );
    const part = f
      .commands()
      .find((command) => command instanceof UploadPartCommand)!;
    expect(part.input).toMatchObject({
      ContentLength: 19,
      ContentMD5: createHash('md5')
        .update(Buffer.alloc(19, 0x61))
        .digest('base64'),
    });
    expect(
      f
        .commands()
        .find((command) => command instanceof CompleteMultipartUploadCommand)
        ?.input,
    ).toMatchObject({
      IfNoneMatch: '*',
      MultipartUpload: { Parts: [{ PartNumber: 1, ETag: 'opaque-1' }] },
    });
    expect(
      f.commands().find((command) => command instanceof HeadObjectCommand)
        ?.input,
    ).toMatchObject({ IfMatch: 'opaque-final', Key: receipt.key });
    expect(f.bindUpload).toHaveBeenCalledWith('upload');
    expect(f.record).toHaveBeenCalledWith(
      expect.objectContaining({
        complete: true,
        localClosed: true,
        requestsClosed: true,
        remoteUncertain: false,
        sentBytes: 19n,
      }),
    );
    expect(receipt).not.toHaveProperty('ready');
  });

  it.each([0n, -1n, 18n, BigInt(Number.MAX_SAFE_INTEGER) + 1n])(
    'should reject invalid/insufficient dedicated cap %s before registration',
    async (reservedBytes) => {
      const f = fixture();
      await expect(
        f.uploader.upload({ ...f.request, reservedBytes }, f.permit),
      ).rejects.toThrow('Artifact upload failed');
      expect(f.register).not.toHaveBeenCalled();
      expect(open).not.toHaveBeenCalled();
    },
  );

  it('should bind finalizable uploads to the full execution tuple, local qualified path, role and original session', async () => {
    const f = fixture();
    const claim = {
      payload: {
        version: 1 as const,
        videoId: f.request.videoId,
        generation: 1,
        outboxId: '44444444-4444-4444-8444-444444444444',
        originalKey: 'original/video',
      },
      fence: '2',
      attempt: 1,
    };
    const receipt = await f.uploader.upload(
      { ...f.request, execution: claim },
      f.permit,
    );
    const expected = {
      claim,
      path: `${cwd}/playback.mp4`,
      bytes: 19n,
      sessionId: f.request.sessionId,
      role: 'playback' as const,
      evidence: {
        identity: { ...f.request.identity, size: 19n },
        sha256: createHash('sha256')
          .update(Buffer.alloc(19, 0x61))
          .digest('hex'),
      },
    };
    await expect(
      assertFinalizationArtifactReceipt(receipt, f.permit, expected),
    ).resolves.toBe(receipt);
    for (const mismatch of [
      { claim: { ...claim, attempt: 2 } },
      { claim: { ...claim, fence: '3' } },
      { sessionId: 'foreign' },
      { path: `${cwd}/other.mp4` },
      { bytes: 18n },
      { role: 'thumbnail' as const },
      { evidence: { ...expected.evidence, sha256: 'b'.repeat(64) } },
      {
        evidence: {
          ...expected.evidence,
          identity: { ...expected.evidence.identity, ino: 99n },
        },
      },
    ]) {
      await expect(
        assertFinalizationArtifactReceipt(receipt, f.permit, {
          ...expected,
          ...mismatch,
        }),
      ).rejects.toThrow();
    }
    await expect(
      assertFinalizationArtifactReceipt({ ...receipt }, f.permit, expected),
    ).rejects.toThrow();
    await expect(
      assertFinalizationArtifactReceipt(
        receipt,
        { register: f.register },
        expected,
      ),
    ).rejects.toThrow();
    f.check.mockRejectedValue(new Error('registration revoked'));
    await expect(
      assertFinalizationArtifactReceipt(receipt, f.permit, expected),
    ).rejects.toThrow();
  });

  it('should authenticate only the exact issued receipt under its original permit and revalidate the registration', async () => {
    const f = fixture();
    const receipt = await f.uploader.upload(f.request, f.permit);
    const binding = f.register.mock.calls[0][0];
    f.check.mockClear();
    await expect(
      assertCurrentArtifactUploadReceipt(receipt, f.permit, binding),
    ).resolves.toBe(receipt);
    expect(f.check).toHaveBeenCalledTimes(1);
    expect(receipt).toMatchObject({
      sessionId: f.request.sessionId,
      contentType: 'video/mp4',
      metadata: binding.metadata,
    });
    expect(Object.isFrozen(receipt.metadata)).toBe(true);
    // Copying even the private symbol is not issuance. Neither JSON nor an
    // inherited/proxied facade may cross this in-process trust boundary.
    for (const forged of [
      undefined,
      null,
      {},
      { ...receipt },
      JSON.parse(
        JSON.stringify(receipt, (_key, value: unknown) =>
          typeof value === 'bigint' ? String(value) : value,
        ),
      ) as unknown,
      Object.create(receipt) as unknown,
      new Proxy(receipt, {}),
    ]) {
      await expect(
        assertCurrentArtifactUploadReceipt(forged, f.permit, binding),
      ).rejects.toThrow('Artifact upload failed');
    }
    expect(f.check).toHaveBeenCalledTimes(1);
    await expect(
      assertCurrentArtifactUploadReceipt(
        receipt,
        { register: f.register },
        binding,
      ),
    ).rejects.toThrow();
    expect(f.check).toHaveBeenCalledTimes(1);
  });

  it.each([
    'videoId',
    'sessionId',
    'generation',
    'fence',
    'attemptId',
    'artifact',
    'key',
    'bucket',
    'expectedBytes',
  ] as const)(
    'should refuse an issued receipt whose expected %s does not match the registered writer',
    async (field) => {
      const f = fixture();
      const receipt = await f.uploader.upload(f.request, f.permit);
      const binding = f.register.mock.calls[0][0];
      const expected = {
        ...binding,
        [field]:
          field === 'generation'
            ? 2
            : field === 'expectedBytes'
              ? 18n
              : 'foreign',
      };
      f.check.mockClear();
      await expect(
        assertCurrentArtifactUploadReceipt(receipt, f.permit, expected),
      ).rejects.toThrow();
      expect(f.check).not.toHaveBeenCalled();
    },
  );

  it.each([
    'fence',
    'abort',
    'deadline',
    'late-abort',
    'late-deadline',
  ] as const)(
    'should reject a genuine receipt after %s invalidates its current registration',
    async (reason) => {
      jest.useFakeTimers();
      const f = fixture();
      const receipt = await f.uploader.upload(f.request, f.permit);
      const binding = f.register.mock.calls[0][0];
      if (reason === 'fence')
        f.check.mockRejectedValue(new Error('secret ledger failure'));
      if (reason === 'abort') f.cancellation.abort();
      if (reason === 'deadline') jest.setSystemTime(f.request.deadline);
      if (reason === 'late-abort')
        f.check.mockImplementationOnce(() => {
          f.cancellation.abort();
          return Promise.resolve();
        });
      if (reason === 'late-deadline')
        f.check.mockImplementationOnce(() => {
          jest.setSystemTime(f.request.deadline);
          return Promise.resolve();
        });
      await expect(
        assertCurrentArtifactUploadReceipt(receipt, f.permit, binding),
      ).rejects.toThrow('Artifact upload failed');
    },
  );

  it('should authenticate normalized playback and either JPEG kind separately, without treating upload proof as media validation', async () => {
    for (const artifact of [
      'playback',
      'thumbnail',
      'thumbnail-fallback',
    ] as const) {
      const f = fixture();
      const receipt = await f.uploader.upload(
        { ...f.request, artifact },
        f.permit,
      );
      const binding = f.register.mock.calls[0][0];
      await expect(
        assertCurrentArtifactUploadReceipt(receipt, f.permit, binding),
      ).resolves.toBe(receipt);
      expect(receipt.contentType).toBe(
        artifact === 'playback' ? 'video/mp4' : 'image/jpeg',
      );
      expect(receipt).not.toHaveProperty('mediaValidated');
      expect(receipt).not.toHaveProperty('durable');
    }
  });

  it.each([0n, -1n, BigInt(partSize) * 10_000n + 1n])(
    'should reject empty or unrepresentable multipart size %s before I/O',
    async (expectedBytes) => {
      const f = fixture();
      await expect(
        f.uploader.upload(
          { ...f.request, expectedBytes, reservedBytes: expectedBytes },
          f.permit,
        ),
      ).rejects.toThrow();
      expect(f.register).not.toHaveBeenCalled();
    },
  );

  it('should not do I/O on lost registration ACK', async () => {
    const f = fixture();
    f.register.mockRejectedValueOnce(new Error('secret database'));
    await expect(f.uploader.upload(f.request, f.permit)).rejects.toThrow(
      'Artifact upload failed',
    );
    expect(lstat).not.toHaveBeenCalled();
    expect(f.send).not.toHaveBeenCalled();
  });

  it.each(['../escape', 'input.media', 'original'] as const)(
    'should refuse arbitrary local artifact %s',
    async (artifact) => {
      const f = fixture();
      await expect(
        f.uploader.upload(
          { ...f.request, artifact } as unknown as ArtifactUploadRequest,
          f.permit,
        ),
      ).rejects.toThrow();
      expect(f.register).not.toHaveBeenCalled();
    },
  );

  it('should ignore an extraneous caller key and snapshot identity/cap before the registration await', async () => {
    const f = fixture();
    const request = {
      ...f.request,
      identity: { ...f.request.identity },
      key: 'original/winner',
    };
    f.register.mockImplementationOnce(() => {
      request.identity.ino = 99n;
      request.reservedBytes = 1n;
      request.videoId = 'changed';
      return Promise.resolve(f.registration);
    });
    const result = await f.uploader.upload(request, f.permit);
    expect(result.key).not.toContain('original');
    expect(result.key).toContain(f.request.videoId);
  });

  it.each([
    'symlink',
    'public-directory',
    'size',
    'inode',
    'hardlink',
    'empty',
  ] as const)('should reject %s source before remote create', async (kind) => {
    const f = fixture();
    if (kind === 'symlink')
      jest.mocked(realpath).mockResolvedValueOnce('/different');
    else if (kind === 'public-directory')
      jest.mocked(lstat).mockResolvedValueOnce({
        isDirectory: () => true,
        isSymbolicLink: () => false,
        uid: process.getuid!(),
        mode: 0o755,
      } as Awaited<ReturnType<typeof lstat>>);
    else
      f.stat.mockResolvedValueOnce({
        ...f.info(),
        ...(kind === 'size'
          ? { size: 20n }
          : kind === 'inode'
            ? { ino: 9n }
            : kind === 'hardlink'
              ? { nlink: 2n }
              : { size: 0n }),
      });
    await expect(f.uploader.upload(f.request, f.permit)).rejects.toThrow();
    expect(f.send).not.toHaveBeenCalled();
  });

  it.each([0, -1, 0.5, 20])(
    'should reject short/invalid read progress %s before any part send',
    async (bytesRead) => {
      const f = fixture();
      f.read.mockImplementationOnce((buffer) =>
        Promise.resolve({ buffer, bytesRead }),
      );
      await expect(f.uploader.upload(f.request, f.permit)).rejects.toThrow();
      expect(
        f.commands().some((command) => command instanceof UploadPartCommand),
      ).toBe(false);
      expect(f.commands().at(-1)).toBeInstanceOf(AbortMultipartUploadCommand);
    },
  );

  it.each(['grow', 'truncate', 'replace', 'modify'] as const)(
    'should reject a source that changes after read (%s) before storage send',
    async (kind) => {
      const f = fixture();
      f.read.mockImplementationOnce((buffer, offset, length) => {
        buffer.fill(0x61, offset, offset + length);
        f.stat.mockResolvedValue({
          ...f.info(),
          ...(kind === 'grow'
            ? { size: 20n }
            : kind === 'truncate'
              ? { size: 18n }
              : kind === 'replace'
                ? { ino: 9n }
                : { mtimeNs: 8n }),
        });
        return Promise.resolve({ buffer, bytesRead: length });
      });
      await expect(f.uploader.upload(f.request, f.permit)).rejects.toThrow();
      expect(
        f.commands().some((command) => command instanceof UploadPartCommand),
      ).toBe(false);
    },
  );

  it.each([partSize, partSize + 3, 2 * partSize])(
    'should stream exact multipart geometry for %s bytes with one bounded buffer and sequential sends',
    async (size) => {
      const f = fixture(size);
      const buffers = new Set<Buffer>();
      let readBytes = 0;
      f.read.mockImplementation((buffer, offset, length) => {
        buffers.add(buffer);
        expect(buffer.length).toBeLessThanOrEqual(partSize);
        expect(length).toBeLessThanOrEqual(1_048_576);
        readBytes += length;
        expect(readBytes).toBeLessThanOrEqual(size);
        buffer.fill(0x61, offset, offset + length);
        return Promise.resolve({ buffer, bytesRead: length });
      });
      await f.uploader.upload(f.request, f.permit);
      const parts = f
        .commands()
        .filter((command) => command instanceof UploadPartCommand);
      expect(parts.map((command) => command.input.ContentLength)).toEqual(
        size === partSize
          ? [partSize]
          : size === 2 * partSize
            ? [partSize, partSize]
            : [partSize, 3],
      );
      expect(parts.map((command) => command.input.PartNumber)).toEqual(
        parts.map((_, index) => index + 1),
      );
      expect(buffers.size).toBe(1);
      expect(readBytes).toBe(size);
    },
  );

  it.each(['abort', 'fence', 'deadline'] as const)(
    'should stop reads/sends after %s, retain the claim and clear owned timers',
    async (kind) => {
      jest.useFakeTimers();
      const f = fixture();
      f.read.mockImplementationOnce((buffer) => {
        if (kind === 'abort') f.cancellation.abort();
        if (kind === 'fence')
          f.check.mockRejectedValue(new Error('stale fence'));
        if (kind === 'deadline') jest.setSystemTime(f.request.deadline + 1);
        return Promise.resolve({ buffer, bytesRead: 1 });
      });
      await expect(f.uploader.upload(f.request, f.permit)).rejects.toThrow();
      expect(f.read).toHaveBeenCalledTimes(1);
      expect(
        f.commands().some((command) => command instanceof UploadPartCommand),
      ).toBe(false);
      expect(
        f
          .commands()
          .some((command) => command instanceof AbortMultipartUploadCommand),
      ).toBe(false);
      expect(f.record).toHaveBeenCalledWith(
        expect.objectContaining({ complete: false, remoteUncertain: true }),
      );
      expect(jest.getTimerCount()).toBe(0);
    },
  );

  it.each(['create', 'part', 'complete'] as const)(
    'should retain remote uncertainty on %s failure without blind abort/retry',
    async (phase) => {
      const f = fixture();
      const original = f.send.getMockImplementation()!;
      f.send.mockImplementation(async (command, options) => {
        if (
          (phase === 'create' &&
            command instanceof CreateMultipartUploadCommand) ||
          (phase === 'part' && command instanceof UploadPartCommand) ||
          (phase === 'complete' &&
            command instanceof CompleteMultipartUploadCommand)
        ) {
          throw Object.assign(new Error('secret endpoint credentials'), {
            name: 'NoSuchUpload',
          });
        }
        return await original(command, options);
      });
      await expect(f.uploader.upload(f.request, f.permit)).rejects.toThrow(
        'Artifact upload failed',
      );
      expect(
        f
          .commands()
          .some((command) => command instanceof AbortMultipartUploadCommand),
      ).toBe(false);
      expect(f.record).toHaveBeenCalledWith(
        expect.objectContaining({ complete: false, remoteUncertain: true }),
      );
    },
  );

  it.each(['size', 'etag', 'metadata', 'content-type', 'status'] as const)(
    'should refuse a HEAD %s mismatch without deleting/aborting the completed object',
    async (kind) => {
      const f = fixture();
      const original = f.send.getMockImplementation()!;
      f.send.mockImplementation(async (command, options) => {
        const response = await original(command, options);
        if (!(command instanceof HeadObjectCommand)) return response;
        return {
          ...response,
          ...(kind === 'size'
            ? { ContentLength: 20 }
            : kind === 'etag'
              ? { ETag: 'other' }
              : kind === 'metadata'
                ? { Metadata: {} }
                : kind === 'content-type'
                  ? { ContentType: 'text/plain' }
                  : { $metadata: { httpStatusCode: 206 } }),
        };
      });
      await expect(f.uploader.upload(f.request, f.permit)).rejects.toThrow();
      expect(
        f
          .commands()
          .some((command) => command instanceof AbortMultipartUploadCommand),
      ).toBe(false);
      expect(f.record).toHaveBeenCalledWith(
        expect.objectContaining({ complete: false, remoteUncertain: true }),
      );
    },
  );

  it('should wait for a blocked read then local close before attempting owned abort or recording', async () => {
    jest.useFakeTimers();
    const f = fixture();
    const reading = deferred<{ buffer: Buffer; bytesRead: number }>();
    const closing = deferred<void>();
    f.read.mockImplementationOnce(() => reading.promise);
    f.close.mockImplementationOnce(() => closing.promise);
    const observed = expect(
      f.uploader.upload(f.request, f.permit),
    ).rejects.toThrow();
    await jest.advanceTimersByTimeAsync(0);
    f.cancellation.abort();
    await jest.advanceTimersByTimeAsync(0);
    expect(f.close).not.toHaveBeenCalled();
    expect(f.record).not.toHaveBeenCalled();
    reading.resolve({ buffer: Buffer.alloc(1), bytesRead: 1 });
    await jest.advanceTimersByTimeAsync(0);
    expect(f.close).toHaveBeenCalledTimes(1);
    expect(f.record).not.toHaveBeenCalled();
    closing.resolve();
    await observed;
    expect(
      f
        .commands()
        .some((command) => command instanceof AbortMultipartUploadCommand),
    ).toBe(false);
  });

  it('should join a late SDK send AND independent request close after cancellation, never treating send rejection as close', async () => {
    jest.useFakeTimers();
    const f = fixture();
    const sending = deferred<Awaited<ReturnType<typeof f.send>>>();
    const closing = deferred<void>();
    f.observe.mockImplementation((command) =>
      command instanceof UploadPartCommand
        ? closing.promise
        : Promise.resolve(),
    );
    const original = f.send.getMockImplementation()!;
    f.send.mockImplementation(async (command, options) =>
      command instanceof UploadPartCommand
        ? await sending.promise
        : await original(command, options),
    );
    const observed = expect(
      f.uploader.upload(f.request, f.permit),
    ).rejects.toThrow();
    await jest.advanceTimersByTimeAsync(0);
    f.cancellation.abort();
    await jest.advanceTimersByTimeAsync(0);
    sending.reject(new Error('timeout is not close'));
    await jest.advanceTimersByTimeAsync(0);
    expect(f.record).not.toHaveBeenCalled();
    expect(f.close).not.toHaveBeenCalled();
    closing.resolve();
    await observed;
    expect(f.record).toHaveBeenCalledWith(
      expect.objectContaining({
        requestsClosed: true,
        complete: false,
        remoteUncertain: true,
      }),
    );
    expect(
      f
        .commands()
        .some((command) => command instanceof AbortMultipartUploadCommand),
    ).toBe(false);
  });

  it('should retain uncertain closure without attempting abort when the independent close proof rejects', async () => {
    const f = fixture();
    f.observe.mockImplementation((command) =>
      command instanceof UploadPartCommand
        ? Promise.reject(new Error('unknown close'))
        : Promise.resolve(),
    );
    await expect(f.uploader.upload(f.request, f.permit)).rejects.toThrow();
    expect(f.record).toHaveBeenCalledWith(
      expect.objectContaining({
        requestsClosed: false,
        complete: false,
        remoteUncertain: true,
      }),
    );
    expect(
      f
        .commands()
        .some((command) => command instanceof AbortMultipartUploadCommand),
    ).toBe(false);
  });

  it('should abort the SDK immediately on observer rejection but retain ownership until the deferred send settles', async () => {
    jest.useFakeTimers();
    const f = fixture();
    const sending = deferred<Awaited<ReturnType<typeof f.send>>>();
    const closing = deferred<void>();
    f.observe.mockImplementation((command) =>
      command instanceof UploadPartCommand
        ? closing.promise
        : Promise.resolve(),
    );
    const original = f.send.getMockImplementation()!;
    f.send.mockImplementation(async (command, options) =>
      command instanceof UploadPartCommand
        ? await sending.promise
        : await original(command, options),
    );
    let settled = false;
    const running = f.uploader.upload(f.request, f.permit);
    const observed = expect(running).rejects.toThrow('Artifact upload failed');
    const settlement = running.then(
      () => {
        settled = true;
      },
      () => {
        settled = true;
      },
    );
    await jest.advanceTimersByTimeAsync(0);
    const signal = f.send.mock.calls.find(
      ([command]) => command instanceof UploadPartCommand,
    )![1].abortSignal;
    expect(signal.aborted).toBe(false);
    closing.reject(new Error('transport close unknown'));
    await jest.advanceTimersByTimeAsync(0);
    expect(signal.aborted).toBe(true);
    expect(settled).toBe(false);
    expect(f.close).not.toHaveBeenCalled();
    expect(f.record).not.toHaveBeenCalled();
    sending.resolve({ ETag: 'late-part', $metadata: { httpStatusCode: 200 } });
    await observed;
    await settlement;
    expect(f.record).toHaveBeenCalledWith(
      expect.objectContaining({
        requestsClosed: false,
        remoteUncertain: true,
        complete: false,
        abortAcknowledged: false,
      }),
    );
    expect(
      f
        .commands()
        .some((command) => command instanceof AbortMultipartUploadCommand),
    ).toBe(false);
    expect(jest.getTimerCount()).toBe(0);
  });

  it.each(['close', 'bind', 'abort', 'record'] as const)(
    'should retain claims on %s persistence/cleanup failure and sanitize the error',
    async (kind) => {
      const f = fixture();
      if (kind === 'close')
        f.close.mockRejectedValueOnce(new Error('secret local path'));
      if (kind === 'bind')
        f.bindUpload.mockRejectedValueOnce(new Error('lost bind ACK'));
      if (kind === 'record')
        f.record.mockRejectedValueOnce(new Error('lost record ACK'));
      if (kind === 'abort') {
        f.read.mockRejectedValueOnce(new Error('local I/O error'));
        const original = f.send.getMockImplementation()!;
        f.send.mockImplementation(async (command, options) => {
          if (command instanceof AbortMultipartUploadCommand)
            throw Object.assign(new Error('secret'), { name: 'NoSuchUpload' });
          return await original(command, options);
        });
      }
      await expect(f.uploader.upload(f.request, f.permit)).rejects.toThrow(
        'Artifact upload failed',
      );
      if (kind === 'close')
        expect(f.record).toHaveBeenCalledWith(
          expect.objectContaining({ localClosed: false, complete: false }),
        );
      if (kind === 'abort')
        expect(f.record).toHaveBeenCalledWith(
          expect.objectContaining({
            remoteUncertain: true,
            abortAcknowledged: false,
            complete: false,
          }),
        );
      if (kind === 'bind')
        expect(
          f.commands().some((command) => command instanceof UploadPartCommand),
        ).toBe(false);
    },
  );

  it('should not refill or reuse a part buffer until send AND its transport close settle', async () => {
    jest.useFakeTimers();
    const f = fixture(partSize + 3);
    f.read.mockImplementation((buffer, offset, length) => {
      buffer.fill(0x61, offset, offset + length);
      return Promise.resolve({ buffer, bytesRead: length });
    });
    const closure = deferred<void>();
    f.observe.mockImplementation((command) =>
      command instanceof UploadPartCommand && command.input.PartNumber === 1
        ? closure.promise
        : Promise.resolve(),
    );
    const running = f.uploader.upload(f.request, f.permit);
    await jest.advanceTimersByTimeAsync(0);
    const reads = f.read.mock.calls.length;
    expect(
      f.commands().filter((command) => command instanceof UploadPartCommand),
    ).toHaveLength(1);
    await jest.advanceTimersByTimeAsync(1_000);
    expect(f.read).toHaveBeenCalledTimes(reads);
    closure.resolve();
    await running;
    expect(
      f.commands().filter((command) => command instanceof UploadPartCommand),
    ).toHaveLength(2);
  });

  it('should close a handle acquired after cancellation, without creating any remote writer', async () => {
    jest.useFakeTimers();
    const f = fixture();
    const handle = await open('fixture', 0);
    jest.mocked(open).mockClear();
    const acquisition = deferred<FileHandle>();
    jest.mocked(open).mockImplementationOnce(() => acquisition.promise);
    const observed = expect(
      f.uploader.upload(f.request, f.permit),
    ).rejects.toThrow();
    await jest.advanceTimersByTimeAsync(0);
    f.cancellation.abort();
    expect(f.close).not.toHaveBeenCalled();
    acquisition.resolve(handle);
    await observed;
    expect(f.close).toHaveBeenCalledTimes(1);
    expect(f.send).not.toHaveBeenCalled();
  });

  it('should abort only its own known upload after local close and await abort request close before recording', async () => {
    jest.useFakeTimers();
    const f = fixture();
    const localClose = deferred<void>();
    const abortClose = deferred<void>();
    f.read.mockRejectedValueOnce(new Error('local read failure'));
    f.close.mockImplementationOnce(() => localClose.promise);
    f.observe.mockImplementation((command) =>
      command instanceof AbortMultipartUploadCommand
        ? abortClose.promise
        : Promise.resolve(),
    );
    const observed = expect(
      f.uploader.upload(f.request, f.permit),
    ).rejects.toThrow();
    await jest.advanceTimersByTimeAsync(0);
    expect(
      f
        .commands()
        .some((command) => command instanceof AbortMultipartUploadCommand),
    ).toBe(false);
    localClose.resolve();
    await jest.advanceTimersByTimeAsync(0);
    expect(f.commands().at(-1)).toBeInstanceOf(AbortMultipartUploadCommand);
    expect(f.commands().at(-1)?.input).toMatchObject({ UploadId: 'upload' });
    expect(f.record).not.toHaveBeenCalled();
    abortClose.resolve();
    await observed;
    expect(f.record).toHaveBeenCalledWith(
      expect.objectContaining({
        abortAcknowledged: true,
        remoteUncertain: true,
        complete: false,
      }),
    );
  });

  it.each(['send-first', 'close-first'] as const)(
    'should monitor a deferred cleanup abort after fence revocation and join send plus close (%s)',
    async (order) => {
      jest.useFakeTimers();
      const f = fixture();
      const sending = deferred<Awaited<ReturnType<typeof f.send>>>();
      const closing = deferred<void>();
      f.read.mockRejectedValueOnce(new Error('local read failure'));
      f.observe.mockImplementation((command) =>
        command instanceof AbortMultipartUploadCommand
          ? closing.promise
          : Promise.resolve(),
      );
      const original = f.send.getMockImplementation()!;
      f.send.mockImplementation(async (command, options) =>
        command instanceof AbortMultipartUploadCommand
          ? await sending.promise
          : await original(command, options),
      );
      let settled = false;
      const running = f.uploader.upload(f.request, f.permit);
      const observed = expect(running).rejects.toThrow(
        'Artifact upload failed',
      );
      const settlement = running.then(
        () => {
          settled = true;
        },
        () => {
          settled = true;
        },
      );
      await jest.advanceTimersByTimeAsync(0);
      expect(f.close).toHaveBeenCalledTimes(1);
      expect(f.commands().at(-1)).toBeInstanceOf(AbortMultipartUploadCommand);
      const signal = f.send.mock.calls.find(
        ([command]) => command instanceof AbortMultipartUploadCommand,
      )![1].abortSignal;
      expect(signal.aborted).toBe(false);
      // A successful cleanup-era poll must rearm despite the local read failure.
      const healthyChecks = f.check.mock.calls.length;
      await jest.advanceTimersByTimeAsync(PHASE03_DEFAULTS.reservationPollMs);
      expect(f.check.mock.calls.length).toBeGreaterThan(healthyChecks);
      expect(signal.aborted).toBe(false);
      expect(settled).toBe(false);
      expect(f.record).not.toHaveBeenCalled();
      const checks = f.check.mock.calls.length;
      f.check.mockRejectedValue(new Error('fence revoked during cleanup'));
      await jest.advanceTimersByTimeAsync(PHASE03_DEFAULTS.reservationPollMs);
      expect(f.check.mock.calls.length).toBeGreaterThan(checks);
      expect(signal.aborted).toBe(true);
      expect(settled).toBe(false);
      expect(f.record).not.toHaveBeenCalled();
      if (order === 'send-first')
        sending.resolve({ $metadata: { httpStatusCode: 204 } });
      else closing.resolve();
      await jest.advanceTimersByTimeAsync(0);
      expect(settled).toBe(false);
      expect(f.record).not.toHaveBeenCalled();
      if (order === 'send-first') closing.resolve();
      else sending.resolve({ $metadata: { httpStatusCode: 204 } });
      await observed;
      await settlement;
      expect(f.record).toHaveBeenCalledWith(
        expect.objectContaining({
          uploadId: 'upload',
          localClosed: true,
          requestsClosed: true,
          complete: false,
          remoteUncertain: true,
          abortAcknowledged: false,
        }),
      );
      expect(
        f
          .commands()
          .filter((command) => command instanceof AbortMultipartUploadCommand),
      ).toHaveLength(1);
      expect(
        f
          .commands()
          .some((command) => command instanceof CompleteMultipartUploadCommand),
      ).toBe(false);
      expect(jest.getTimerCount()).toBe(0);
    },
  );

  it('should revalidate the fence while a storage request is idle and retain it until actual close', async () => {
    jest.useFakeTimers();
    const f = fixture();
    const closure = deferred<void>();
    f.observe.mockImplementation((command) =>
      command instanceof UploadPartCommand
        ? closure.promise
        : Promise.resolve(),
    );
    const observed = expect(
      f.uploader.upload(f.request, f.permit),
    ).rejects.toThrow();
    await jest.advanceTimersByTimeAsync(0);
    f.check.mockRejectedValue(new Error('lost fence'));
    await jest.advanceTimersByTimeAsync(1_000);
    expect(f.record).not.toHaveBeenCalled();
    expect(f.close).not.toHaveBeenCalled();
    closure.resolve();
    await observed;
    expect(f.record).toHaveBeenCalledWith(
      expect.objectContaining({ complete: false, remoteUncertain: true }),
    );
    expect(jest.getTimerCount()).toBe(0);
  });

  it('should not return a receipt when ownership is lost during durable settlement', async () => {
    const f = fixture();
    f.record.mockImplementationOnce(() => {
      f.check.mockRejectedValue(new Error('stale fence'));
      return Promise.resolve();
    });
    await expect(f.uploader.upload(f.request, f.permit)).rejects.toThrow(
      'Artifact upload failed',
    );
  });

  it.each(['thumbnail', 'thumbnail-fallback'] as const)(
    'should map only fixed %s local names to JPEG metadata',
    async (artifact) => {
      const f = fixture();
      const receipt = await f.uploader.upload(
        { ...f.request, artifact },
        f.permit,
      );
      expect(receipt.key).toMatch(new RegExp(`/${artifact}\\.jpg$`));
      const create = f
        .commands()
        .find((command) => command instanceof CreateMultipartUploadCommand)!;
      expect(create.input).toMatchObject({
        ContentType: 'image/jpeg',
        Metadata: {
          'artifact-kind': artifact,
          'execution-fence': '2',
          'artifact-bytes': '19',
        },
      });
    },
  );
});
