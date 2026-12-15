import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import type { ChildProcess } from 'node:child_process';
import { checkGuard, MediaProcess, type MediaSpawn } from './media-process';
import {
  assertMediaCommand,
  buildEncodeCommand,
  buildProbeCommand,
  buildThumbnailCommand,
  deriveCommand,
} from './media-commands';

describe('MediaProcess', () => {
  let child: EventEmitter & {
    stdout: PassThrough;
    stderr: PassThrough;
    kill: jest.Mock;
  };
  let spawn: jest.MockedFunction<MediaSpawn>;
  const guard = {
    check: jest.fn((): Promise<void> => Promise.resolve(undefined)),
  };
  const command = buildProbeCommand('/scratch/attempt', 30_000);

  beforeEach(() => {
    jest.useFakeTimers();
    guard.check.mockReset().mockResolvedValue(undefined);
    child = Object.assign(new EventEmitter(), {
      stdout: new PassThrough(),
      stderr: new PassThrough(),
      kill: jest.fn(() => true),
    });
    spawn = jest.fn<ReturnType<MediaSpawn>, Parameters<MediaSpawn>>(
      () => child as unknown as ChildProcess,
    );
  });
  afterEach(() => jest.useRealTimers());

  it('should derive only authenticated non-extending timeouts and preserve the issued cap', () => {
    const encode = buildEncodeCommand('/scratch/attempt', 0, null, 0, 1, 123n);
    const derived = deriveCommand(encode, 100);
    expect(() => assertMediaCommand(derived)).not.toThrow();
    expect(derived.args).toBe(encode.args);
    expect(derived.fileSizeCeilingBytes).toBe(123n);
    expect(Object.isFrozen(derived)).toBe(true);
    for (const timeout of [0, -1, 0.5, encode.timeoutMs + 1, NaN]) {
      expect(() => deriveCommand(encode, timeout)).toThrow();
    }
    for (const forged of [
      { ...encode },
      new Proxy(encode, {}),
      Object.create(encode) as typeof encode,
    ]) {
      expect(() => deriveCommand(forged, 100)).toThrow(
        'Untrusted media command',
      );
    }
  });

  it.each(['encode', 'thumbnail', 'fallback'] as const)(
    'should enforce both %s file limits before fixed FFmpeg without a shell',
    async (kind) => {
      const capped =
        kind === 'encode'
          ? buildEncodeCommand('/scratch/attempt', 0, null, 0, 1, 123n)
          : buildThumbnailCommand(
              '/scratch/attempt',
              1,
              kind === 'fallback',
              30_000,
              123n,
            );
      const running = new MediaProcess(spawn).run(
        capped,
        guard,
        new AbortController().signal,
      );
      await jest.advanceTimersByTimeAsync(0);
      expect(spawn).toHaveBeenCalledWith(
        '/usr/bin/prlimit',
        ['--fsize=123:123', '--', '/usr/bin/ffmpeg', ...capped.args],
        expect.objectContaining({ shell: false }),
      );
      child.emit('close', 0, null);
      await expect(running).resolves.toEqual({ stdout: '' });
    },
  );

  it.each([undefined, 0n, -1n, 9_223_372_036_854_775_808n])(
    'should reject a missing or invalid output allocation %s before spawning',
    (cap) => {
      expect(() =>
        buildEncodeCommand('/scratch/attempt', 0, null, 0, 1, cap as bigint),
      ).toThrow();
      expect(() =>
        buildThumbnailCommand(
          '/scratch/attempt',
          1,
          false,
          30_000,
          cap as bigint,
        ),
      ).toThrow();
      expect(spawn).not.toHaveBeenCalled();
    },
  );

  it('should never fall back to uncapped FFmpeg when prlimit cannot spawn', async () => {
    spawn.mockImplementation(() => {
      throw new Error('ENOENT');
    });
    await expect(
      new MediaProcess(spawn).run(
        buildEncodeCommand('/scratch/attempt', 0, null, 0, 1, 123n),
        guard,
        new AbortController().signal,
      ),
    ).rejects.toMatchObject({ code: 'SPAWN' });
    expect(spawn).toHaveBeenCalledTimes(1);
    expect(spawn.mock.calls[0]?.[0]).toBe('/usr/bin/prlimit');
  });

  it('should TERM then KILL the capped exec child and still wait for close', async () => {
    const capped = deriveCommand(
      buildEncodeCommand('/scratch/attempt', 0, null, 0, 1, 123n),
      100,
    );
    const running = new MediaProcess(spawn).run(
      capped,
      guard,
      new AbortController().signal,
    );
    const rejection = expect(running).rejects.toMatchObject({
      code: 'TIMEOUT',
    });
    await jest.advanceTimersByTimeAsync(100);
    expect(child.kill).toHaveBeenCalledWith('SIGTERM');
    await jest.advanceTimersByTimeAsync(5_000);
    expect(child.kill).toHaveBeenCalledWith('SIGKILL');
    child.emit('close', null, 'SIGKILL');
    await rejection;
  });

  it.each([
    [null, 'SIGXFSZ'],
    [1, null],
  ] as const)(
    'should retain capped child ownership until close for exit %s/%s',
    async (code, termination) => {
      const capped = buildEncodeCommand(
        '/scratch/attempt',
        0,
        null,
        0,
        1,
        123n,
      );
      const running = new MediaProcess(spawn).run(
        capped,
        guard,
        new AbortController().signal,
      );
      const rejection = expect(running).rejects.toMatchObject({ code: 'EXIT' });
      await jest.advanceTimersByTimeAsync(0);
      let settled = false;
      void running.then(
        () => {
          settled = true;
        },
        () => {
          settled = true;
        },
      );
      child.emit('exit', code, termination);
      await jest.advanceTimersByTimeAsync(0);
      expect(settled).toBe(false);
      child.emit('close', code, termination);
      await rejection;
    },
  );

  it('should accept a long overall deadline and remove all timers on early close', async () => {
    const running = new MediaProcess(spawn).run(
      buildProbeCommand('/scratch/attempt', 2_160_000_000),
      guard,
      new AbortController().signal,
    );
    await jest.advanceTimersByTimeAsync(0);
    expect(child.kill).not.toHaveBeenCalled();
    child.emit('close', 0, null);
    await expect(running).resolves.toEqual({ stdout: '' });
    expect(jest.getTimerCount()).toBe(0);
  });

  it('should not spawn if the overall deadline expires during the pre-spawn guard', async () => {
    guard.check.mockImplementation(() => {
      jest.setSystemTime(Date.now() + 101);
      return Promise.resolve();
    });
    await expect(
      new MediaProcess(spawn).run(
        buildProbeCommand('/scratch/attempt', 100),
        guard,
        new AbortController().signal,
      ),
    ).rejects.toMatchObject({ code: 'TIMEOUT' });
    expect(spawn).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('should promptly cancel a pre-spawn guard even when it ignores cancellation', async () => {
    const controller = new AbortController();
    guard.check.mockImplementation(() => new Promise<void>(() => undefined));
    const running = new MediaProcess(spawn).run(
      command,
      guard,
      controller.signal,
    );
    const rejection = expect(running).rejects.toMatchObject({ code: 'GUARD' });
    controller.abort();
    await rejection;
    expect(spawn).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  });
  it('should handle cancellation triggered synchronously inside a guard', async () => {
    const controller = new AbortController();
    const checking = checkGuard(
      {
        check: () => {
          controller.abort();
          return new Promise<void>(() => undefined);
        },
      },
      controller.signal,
    );
    await expect(checking).rejects.toMatchObject({ code: 'GUARD' });
    expect(jest.getTimerCount()).toBe(0);
  });

  it('should spawn a fixed executable without shell, inherited secrets or stdin', async () => {
    const running = new MediaProcess(spawn).run(
      command,
      guard,
      new AbortController().signal,
    );
    await jest.advanceTimersByTimeAsync(0);
    expect(spawn).toHaveBeenCalledWith(
      '/usr/bin/ffprobe',
      expect.any(Array),
      expect.objectContaining({
        shell: false,
        cwd: '/scratch/attempt',
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { LANG: 'C', LC_ALL: 'C', AV_LOG_FORCE_NOCOLOR: '1' },
      }),
    );
    child.stdout.write('{}');
    child.emit('exit', 0);
    let settled = false;
    void running.finally(() => {
      settled = true;
    });
    await jest.advanceTimersByTimeAsync(0);
    expect(settled).toBe(false);
    child.emit('close', 0, null);
    await expect(running).resolves.toEqual({ stdout: '{}' });
  });
  it('should TERM then KILL on timeout but retain ownership until close', async () => {
    const running = new MediaProcess(spawn).run(
      command,
      guard,
      new AbortController().signal,
    );
    const rejection = expect(running).rejects.toMatchObject({
      code: 'TIMEOUT',
    });
    await jest.advanceTimersByTimeAsync(30_000);
    expect(child.kill).toHaveBeenCalledWith('SIGTERM');
    await jest.advanceTimersByTimeAsync(5_000);
    expect(child.kill).toHaveBeenCalledWith('SIGKILL');
    child.emit('close', null, 'SIGKILL');
    await rejection;
  });
  it('should cancel on pressure/fence loss and never interpret exit zero as success', async () => {
    const running = new MediaProcess(spawn).run(
      command,
      guard,
      new AbortController().signal,
    );
    const rejection = expect(running).rejects.toMatchObject({ code: 'GUARD' });
    await jest.advanceTimersByTimeAsync(0);
    guard.check.mockRejectedValue(new Error('ENOSPC / stale fence'));
    await jest.advanceTimersByTimeAsync(1_000);
    expect(child.kill).toHaveBeenCalledWith('SIGTERM');
    child.emit('close', 0, null);
    await rejection;
  });
  it('should bound probe stdout, drain stderr and omit raw diagnostics from errors', async () => {
    const running = new MediaProcess(spawn).run(
      command,
      guard,
      new AbortController().signal,
    );
    const rejection = expect(running).rejects.toMatchObject({
      code: 'OUTPUT_LIMIT',
      message: 'Media process failed',
    });
    await jest.advanceTimersByTimeAsync(0);
    child.stderr.write(Buffer.alloc(100_000, 's'));
    child.stdout.write(Buffer.alloc(1_048_577));
    expect(child.kill).toHaveBeenCalledWith('SIGTERM');
    child.emit('close', 0, null);
    await rejection;
  });
  it('should not spawn when aborted or admission is missing/denied', async () => {
    guard.check.mockRejectedValue(new Error('no capacity'));
    await expect(
      new MediaProcess(spawn).run(command, guard, new AbortController().signal),
    ).rejects.toMatchObject({ code: 'GUARD' });
    expect(spawn).not.toHaveBeenCalled();
  });
  it('should wait for close after an asynchronous spawn error', async () => {
    const running = new MediaProcess(spawn).run(
      command,
      guard,
      new AbortController().signal,
    );
    const rejection = expect(running).rejects.toMatchObject({ code: 'SPAWN' });
    await jest.advanceTimersByTimeAsync(0);
    child.emit('error', new Error('private path'));
    child.emit('close', -2, null);
    await rejection;
  });
  it('should not signal an exited PID while still retaining ownership until stdio close', async () => {
    const controller = new AbortController();
    const running = new MediaProcess(spawn).run(
      command,
      guard,
      controller.signal,
    );
    const rejection = expect(running).rejects.toMatchObject({ code: 'ABORT' });
    await jest.advanceTimersByTimeAsync(0);
    child.emit('exit', 0, null);
    controller.abort();
    await jest.advanceTimersByTimeAsync(5_000);
    expect(child.kill).not.toHaveBeenCalled();
    child.emit('close', 0, null);
    await rejection;
  });
  it('should not escalate to KILL after TERM was followed by exit but not close', async () => {
    const controller = new AbortController();
    const running = new MediaProcess(spawn).run(
      command,
      guard,
      controller.signal,
    );
    const rejection = expect(running).rejects.toMatchObject({ code: 'ABORT' });
    await jest.advanceTimersByTimeAsync(0);
    controller.abort();
    child.emit('exit', null, 'SIGTERM');
    await jest.advanceTimersByTimeAsync(5_000);
    expect(child.kill).toHaveBeenCalledTimes(1);
    child.emit('close', null, 'SIGTERM');
    await rejection;
  });
  it('should reject a forged command before spawning', async () => {
    await expect(
      new MediaProcess(spawn).run(
        { ...command, args: ['https://untrusted'] },
        guard,
        new AbortController().signal,
      ),
    ).rejects.toThrow('Untrusted media command');
    expect(spawn).not.toHaveBeenCalled();
  });
  it('should abort an active child and keep waiting if KILL does not prove close', async () => {
    const controller = new AbortController();
    const running = new MediaProcess(spawn).run(
      command,
      guard,
      controller.signal,
    );
    const rejection = expect(running).rejects.toMatchObject({ code: 'ABORT' });
    await jest.advanceTimersByTimeAsync(0);
    controller.abort();
    child.kill.mockReturnValue(false);
    await jest.advanceTimersByTimeAsync(5_000);
    expect(child.kill).toHaveBeenLastCalledWith('SIGKILL');
    child.emit('close', null, 'SIGKILL');
    await rejection;
  });
});
