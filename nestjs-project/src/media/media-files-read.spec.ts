import { createHash } from 'node:crypto';
import { lstat, open, realpath, type FileHandle } from 'node:fs/promises';
import { LocalMediaFiles } from './media-files';
import type { MediaInspectionContext } from './media-inspection';

jest.mock('node:fs/promises', () => ({
  open: jest.fn(),
  lstat: jest.fn(),
  realpath: jest.fn(),
}));

describe('LocalMediaFiles bounded reads', () => {
  const context = (): MediaInspectionContext => ({
    signal: new AbortController().signal,
    deadline: Date.now() + 90_000,
    guard: { check: () => Promise.resolve(undefined) },
  });
  afterEach(() => jest.resetAllMocks());

  function fixture(bytes: Buffer, fail = false) {
    const read = jest.fn(
      (buffer: Buffer, offset: number, length: number, position: number) => {
        if (fail) return Promise.reject(new Error('read failed'));
        const bytesRead = Math.min(
          2,
          length,
          Math.max(0, bytes.length - position),
        );
        bytes.copy(buffer, offset, position, position + bytesRead);
        return Promise.resolve({ buffer, bytesRead });
      },
    );
    const close = jest.fn((): Promise<void> => Promise.resolve(undefined));
    jest.mocked(open).mockResolvedValue({
      stat: () => Promise.resolve({ isFile: () => true, nlink: 1 }),
      read,
      close,
    } as unknown as FileHandle);
    return { read, close };
  }

  function hashFixture(bytes = Buffer.alloc(1_048_579, 0x41)) {
    const identity = {
      dev: 1n,
      ino: 2n,
      size: BigInt(bytes.length),
      mtimeNs: 3n,
      ctimeNs: 4n,
    };
    const info = () => ({
      ...identity,
      nlink: 1n,
      mode: 0o600n,
      uid: BigInt(process.getuid!()),
      isFile: () => true,
    });
    const stat = jest.fn(() => Promise.resolve(info()));
    const read = jest.fn(
      (buffer: Buffer, offset: number, length: number, position: number) => {
        const bytesRead = Math.min(length, bytes.length - position);
        bytes.copy(buffer, offset, position, position + bytesRead);
        return Promise.resolve({ buffer, bytesRead });
      },
    );
    const close = jest.fn((): Promise<void> => Promise.resolve(undefined));
    jest
      .mocked(open)
      .mockResolvedValue({ stat, read, close } as unknown as FileHandle);
    jest
      .mocked(lstat)
      .mockImplementation(() => Promise.resolve(info() as never));
    return { identity, stat, read, close, bytes };
  }

  it('should stream SHA256 in bounded reads on one owned handle, checking identity before/after and awaiting close', async () => {
    const f = hashFixture();
    const evidence = await new LocalMediaFiles().identityHash(
      '/scratch/attempt',
      'playback.mp4',
      context(),
    );
    expect(evidence).toEqual({
      identity: f.identity,
      sha256: createHash('sha256').update(f.bytes).digest('hex'),
    });
    expect(f.read).toHaveBeenCalledTimes(2);
    expect(f.read.mock.calls.every(([, , length]) => length <= 1_048_576)).toBe(
      true,
    );
    expect(f.stat).toHaveBeenCalledTimes(2);
    expect(f.close).toHaveBeenCalledTimes(1);
    expect(Object.isFrozen(evidence.identity)).toBe(true);
  });

  it.each(['dev', 'ino', 'size', 'mtimeNs', 'ctimeNs'] as const)(
    'should refuse changed %s during hashing and close the handle',
    async (field) => {
      const f = hashFixture();
      f.read.mockImplementationOnce((buffer) => {
        f.identity[field]++;
        return Promise.resolve({ buffer, bytesRead: 1_048_576 });
      });
      await expect(
        new LocalMediaFiles().identityHash(
          '/scratch/attempt',
          'playback.mp4',
          context(),
        ),
      ).rejects.toThrow();
      expect(f.close).toHaveBeenCalledTimes(1);
    },
  );

  it.each(['abort', 'deadline', 'fence'] as const)(
    'should reject %s during hashing and await owned close',
    async (failure) => {
      const f = hashFixture();
      const controller = new AbortController();
      let lost = false;
      const inspection = {
        ...context(),
        signal: controller.signal,
        guard: {
          check: () => {
            if (lost) return Promise.reject(new Error('lost'));
            return Promise.resolve();
          },
        },
      };
      f.read.mockImplementationOnce((buffer) => {
        if (failure === 'abort') controller.abort();
        if (failure === 'deadline') inspection.deadline = Date.now() - 1;
        if (failure === 'fence') lost = true;
        return Promise.resolve({ buffer, bytesRead: 1 });
      });
      await expect(
        new LocalMediaFiles().identityHash(
          '/scratch/attempt',
          'playback.mp4',
          inspection,
        ),
      ).rejects.toThrow();
      expect(f.read).toHaveBeenCalledTimes(1);
      expect(f.close).toHaveBeenCalledTimes(1);
    },
  );

  it('should retain a cancelled hash until pending read and close both settle', async () => {
    jest.useFakeTimers();
    try {
      const f = hashFixture();
      const controller = new AbortController();
      let finishRead!: () => void;
      let finishClose!: () => void;
      f.read.mockImplementationOnce(
        (buffer) =>
          new Promise((resolve) => {
            finishRead = () => resolve({ buffer, bytesRead: 1 });
          }),
      );
      f.close.mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            finishClose = resolve;
          }),
      );
      let settled = false;
      const observed = new LocalMediaFiles()
        .identityHash('/scratch/attempt', 'playback.mp4', {
          ...context(),
          signal: controller.signal,
        })
        .then(
          () => {
            settled = true;
          },
          (error: unknown) => {
            settled = true;
            return error;
          },
        );
      await jest.advanceTimersByTimeAsync(0);
      expect(f.read).toHaveBeenCalledTimes(1);
      controller.abort();
      await jest.advanceTimersByTimeAsync(0);
      expect(settled).toBe(false);
      expect(f.close).not.toHaveBeenCalled();
      finishRead();
      await jest.advanceTimersByTimeAsync(0);
      expect(f.close).toHaveBeenCalledTimes(1);
      expect(settled).toBe(false);
      finishClose();
      expect(await observed).toMatchObject({ code: 'ABORT' });
    } finally {
      jest.useRealTimers();
    }
  });

  it('should reject close uncertainty rather than issue hashing evidence', async () => {
    const f = hashFixture(Buffer.from('AAA'));
    f.close.mockRejectedValueOnce(new Error('close uncertain'));
    await expect(
      new LocalMediaFiles().identityHash(
        '/scratch/attempt',
        'input.media',
        context(),
      ),
    ).rejects.toThrow('close uncertain');
  });

  it('should reject canceled workspace validation before any filesystem call', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      new LocalMediaFiles().assertWorkspace('/scratch/attempt', {
        ...context(),
        signal: controller.signal,
      }),
    ).rejects.toMatchObject({ code: 'ABORT' });
    expect(lstat).not.toHaveBeenCalled();
    expect(realpath).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it('should assemble short reads using advancing file and buffer offsets until EOF', async () => {
    const bytes = Buffer.from([
      0x1a, 0x45, 0xdf, 0xa3, 0x87, 0x42, 0x82, 0x84, 0x77, 0x65, 0x62, 0x6d,
    ]);
    const { read, close } = fixture(bytes);
    await expect(
      new LocalMediaFiles().container('/scratch/attempt', context()),
    ).resolves.toBe('webm');
    expect(read).toHaveBeenNthCalledWith(2, expect.any(Buffer), 2, 65_534, 2);
    expect(read).toHaveBeenCalledTimes(7);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('should terminate at zero bytes and still close on read failure', async () => {
    const empty = fixture(Buffer.alloc(0));
    await expect(
      new LocalMediaFiles().container('/scratch/attempt', context()),
    ).resolves.toBeUndefined();
    expect(empty.read).toHaveBeenCalledTimes(1);
    expect(empty.close).toHaveBeenCalledTimes(1);
    const failed = fixture(Buffer.alloc(0), true);
    await expect(
      new LocalMediaFiles().container('/scratch/attempt', context()),
    ).rejects.toThrow('read failed');
    expect(failed.close).toHaveBeenCalledTimes(1);
  });

  it.each(['abort', 'fence', 'deadline'] as const)(
    'should stop short reads on %s and close the owned handle',
    async (failure) => {
      const controller = new AbortController();
      let lost = false;
      const inspection = {
        signal: controller.signal,
        deadline: Date.now() + 90_000,
        guard: {
          check: () => {
            if (lost) return Promise.reject(new Error('stale fence'));
            return Promise.resolve();
          },
        },
      };
      const { read, close } = fixture(Buffer.alloc(100));
      read.mockImplementationOnce((buffer) => {
        if (failure === 'abort') controller.abort();
        if (failure === 'fence') lost = true;
        if (failure === 'deadline') inspection.deadline = Date.now() - 1;
        return Promise.resolve({ buffer, bytesRead: 2 });
      });
      await expect(
        new LocalMediaFiles().container('/scratch/attempt', inspection),
      ).rejects.toMatchObject({
        code:
          failure === 'abort'
            ? 'ABORT'
            : failure === 'fence'
              ? 'GUARD'
              : 'TIMEOUT',
      });
      expect(read).toHaveBeenCalledTimes(1);
      expect(close).toHaveBeenCalledTimes(1);
    },
  );

  it.each(['abort', 'deadline', 'fence'] as const)(
    'should retain a blocked read after %s until read settles AND close settles',
    async (failure) => {
      jest.useFakeTimers();
      try {
        const controller = new AbortController();
        let lost = false;
        const inspection = {
          ...context(),
          signal: controller.signal,
          deadline: Date.now() + (failure === 'deadline' ? 100 : 90_000),
          guard: {
            check: () => {
              if (lost) return Promise.reject(new Error('stale fence'));
              return Promise.resolve();
            },
          },
        };
        const { read, close } = fixture(Buffer.alloc(100));
        let finishRead!: () => void;
        let finishClose!: () => void;
        read.mockImplementationOnce(
          (buffer) =>
            new Promise((resolve) => {
              finishRead = () => resolve({ buffer, bytesRead: 2 });
            }),
        );
        close.mockImplementationOnce(
          () =>
            new Promise<void>((resolve) => {
              finishClose = resolve;
            }),
        );
        const running = new LocalMediaFiles().container(
          '/scratch/attempt',
          inspection,
        );
        let settled = false;
        const observed = running.then(
          () => {
            settled = true;
          },
          (error: unknown) => {
            settled = true;
            return error;
          },
        );
        await jest.advanceTimersByTimeAsync(0);
        expect(read).toHaveBeenCalledTimes(1);
        if (failure === 'abort') controller.abort();
        if (failure === 'fence') lost = true;
        await jest.advanceTimersByTimeAsync(101);
        expect(settled).toBe(false);
        expect(close).not.toHaveBeenCalled();
        finishRead();
        await jest.advanceTimersByTimeAsync(0);
        expect(close).toHaveBeenCalledTimes(1);
        expect(settled).toBe(false);
        expect(read).toHaveBeenCalledTimes(1);
        finishClose();
        expect(await observed).toMatchObject({
          code:
            failure === 'abort'
              ? 'ABORT'
              : failure === 'fence'
                ? 'GUARD'
                : 'TIMEOUT',
        });
        expect(jest.getTimerCount()).toBe(0);
      } finally {
        jest.useRealTimers();
      }
    },
  );

  it('should close a handle acquired after cancellation without starting stat or read', async () => {
    const controller = new AbortController();
    const { read, close } = fixture(Buffer.alloc(100));
    const stat = jest.fn();
    jest.mocked(open).mockImplementationOnce(() => {
      controller.abort();
      return Promise.resolve({ stat, read, close } as unknown as FileHandle);
    });
    await expect(
      new LocalMediaFiles().container('/scratch/attempt', {
        ...context(),
        signal: controller.signal,
      }),
    ).rejects.toMatchObject({ code: 'ABORT' });
    expect(stat).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('should reject cancellation arriving while close is pending rather than return a successful inspection', async () => {
    const controller = new AbortController();
    const close = jest.fn(() => {
      controller.abort();
      return Promise.resolve();
    });
    jest.mocked(open).mockResolvedValue({
      stat: () =>
        Promise.resolve({ isFile: () => true, nlink: 1n, size: 100n }),
      close,
    } as unknown as FileHandle);
    await expect(
      new LocalMediaFiles().size('/scratch/attempt/playback.mp4', {
        ...context(),
        signal: controller.signal,
      }),
    ).rejects.toMatchObject({ code: 'ABORT' });
    expect(close).toHaveBeenCalledTimes(1);
  });
});
