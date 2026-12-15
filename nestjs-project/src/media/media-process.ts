import {
  spawn,
  type ChildProcess,
  type SpawnOptions,
} from 'node:child_process';
import {
  assertMediaCommand,
  assertMediaOutputCeiling,
  type MediaCommand,
} from './media-commands';
import { mediaDeadline, scheduleMediaDeadline } from './media-deadline';

/** Trusted future admission adapter: validate live reservation/fence, ALL device
 * budgets, local/remote growth and filesystem errors; no expiry-only success.
 * No production implementation is supplied by this offline pure core. */
export interface MediaIoGuard {
  check(signal: AbortSignal): Promise<void>;
}
export type MediaSpawn = (
  file: string,
  args: readonly string[],
  options: SpawnOptions,
) => ChildProcess;
export type MediaProcessCode =
  | 'SPAWN'
  | 'EXIT'
  | 'TIMEOUT'
  | 'ABORT'
  | 'GUARD'
  | 'OUTPUT_LIMIT'
  | 'STALL';
export class MediaProcessError extends Error {
  constructor(readonly code: MediaProcessCode) {
    super('Media process failed');
  }
}

/** Owns exactly one child per call. Rejection, like success, occurs ONLY on
 * close. A kernel-stuck child intentionally remains owned/pending; caller's
 * worker watchdog must terminate the container, NOT release/clean on a timer. */
export class MediaProcess {
  constructor(private readonly spawnChild: MediaSpawn = spawn) {}

  async run(
    command: MediaCommand,
    guard: MediaIoGuard,
    signal: AbortSignal,
  ): Promise<{ stdout: string }> {
    assertMediaCommand(command);
    const writesFile =
      command.kind === 'encode' || command.kind === 'thumbnail';
    if (writesFile) assertMediaOutputCeiling(command.fileSizeCeilingBytes);
    // prlimit execs FFmpeg in the same child, without an intermediate shell.
    // Failure to set either limit or exec must fail, never retry uncapped.
    const executable = writesFile ? '/usr/bin/prlimit' : command.executable;
    const args = writesFile
      ? [
          `--fsize=${command.fileSizeCeilingBytes}:${command.fileSizeCeilingBytes}`,
          '--',
          command.executable,
          ...command.args,
        ]
      : command.args;
    const expiresAt = mediaDeadline(command.timeoutMs);
    if (signal.aborted) throw new MediaProcessError('ABORT');
    await checkGuard(guard, signal);
    if (signal.aborted) throw new MediaProcessError('ABORT');
    if (Date.now() >= expiresAt) throw new MediaProcessError('TIMEOUT');
    return await new Promise((resolve, reject) => {
      let child: ChildProcess;
      try {
        child = this.spawnChild(executable, args, {
          cwd: command.cwd,
          shell: false,
          stdio: ['ignore', 'pipe', 'pipe'],
          windowsHide: true,
          env: { LANG: 'C', LC_ALL: 'C', AV_LOG_FORCE_NOCOLOR: '1' },
        });
      } catch {
        reject(new MediaProcessError('SPAWN'));
        return;
      }
      let failure: MediaProcessCode | undefined;
      let closed = false;
      let exited = false;
      let stdoutBytes = 0;
      const stdout: Buffer[] = [];
      let stderrTail = Buffer.alloc(0);
      let progressLine = '';
      let greatestProgress = -1;
      let lastProgressAt = Date.now();
      let escalation: ReturnType<typeof setTimeout> | undefined;
      let poll: ReturnType<typeof setTimeout> | undefined;
      const monitorAbort = new AbortController();
      const stop = (code: MediaProcessCode) => {
        if (closed || failure) return;
        failure = code;
        // exit is not stdio closure, but it does forbid signalling a PID that
        // the OS could already have reused. Ownership still lasts until close.
        if (exited) return;
        try {
          child.kill('SIGTERM');
        } catch {
          /* close is still required */
        }
        escalation = setTimeout(() => {
          if (!closed && !exited) {
            try {
              child.kill('SIGKILL');
            } catch {
              /* retain ownership */
            }
          }
        }, 5_000);
      };
      const abort = () => stop('ABORT');
      const cancelDeadline = scheduleMediaDeadline(expiresAt, () =>
        stop('TIMEOUT'),
      );
      const monitor = async () => {
        try {
          await checkGuard(guard, monitorAbort.signal);
        } catch {
          if (!closed) stop('GUARD');
        }
        if (closed || failure) return;
        if (command.kind !== 'probe' && Date.now() - lastProgressAt >= 120_000)
          stop('STALL');
        if (!failure)
          poll = setTimeout(() => {
            void monitor();
          }, 1_000);
      };
      signal.addEventListener('abort', abort, { once: true });
      child.once('exit', () => {
        exited = true;
        if (escalation) clearTimeout(escalation);
      });
      child.on('error', () => stop('SPAWN'));
      child.stdout?.on('error', () => stop('EXIT'));
      child.stderr?.on('error', () => stop('EXIT'));
      child.stderr?.on('data', (data: Buffer) => {
        // Drain ALL bytes, retain at most 64KiB, never attach raw text to errors.
        const tail = data.subarray(Math.max(0, data.length - 65_536));
        stderrTail = Buffer.concat([stderrTail, tail]).subarray(-65_536);
      });
      child.stdout?.on('data', (data: Buffer) => {
        if (command.kind === 'probe') {
          stdoutBytes += data.length;
          if (stdoutBytes > 1_048_576) stop('OUTPUT_LIMIT');
          else stdout.push(Buffer.from(data));
        } else {
          // ffmpeg progress lines are bounded independently of total runtime.
          if (data.length > 65_536) {
            stop('OUTPUT_LIMIT');
            return;
          }
          progressLine += data.toString('ascii');
          if (progressLine.length > 65_536) {
            stop('OUTPUT_LIMIT');
            return;
          }
          const lines = progressLine.split('\n');
          progressLine = lines.pop() ?? '';
          for (const line of lines) {
            const match = /^out_time_ms=(\d+)\r?$/.exec(line);
            if (match) {
              const value = Number(match[1]);
              if (Number.isSafeInteger(value) && value > greatestProgress) {
                greatestProgress = value;
                lastProgressAt = Date.now();
              }
            }
          }
        }
      });
      child.once(
        'close',
        (code: number | null, termination: NodeJS.Signals | null) => {
          closed = true;
          cancelDeadline();
          if (escalation) clearTimeout(escalation);
          if (poll) clearTimeout(poll);
          monitorAbort.abort();
          signal.removeEventListener('abort', abort);
          stderrTail = Buffer.alloc(0);
          if (failure || code !== 0 || termination !== null)
            reject(new MediaProcessError(failure ?? 'EXIT'));
          else resolve({ stdout: Buffer.concat(stdout).toString('utf8') });
        },
      );
      if (!child.stdout || !child.stderr) stop('SPAWN');
      if (signal.aborted) abort();
      poll = setTimeout(() => {
        void monitor();
      }, 1_000);
    });
  }
}

/** Bound a read-only guard call. A failed/timed-out check cancels processing;
 * this deadline is never evidence that a writer closed or a reservation freed. */
export async function checkGuard(
  guard: MediaIoGuard,
  signal: AbortSignal,
): Promise<void> {
  if (!guard || typeof guard.check !== 'function' || signal.aborted)
    throw new MediaProcessError('GUARD');
  const controller = new AbortController();
  let abort = () => controller.abort();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    // Install cancellation before invoking user code: even a guard that ignores
    // its signal (or aborts synchronously) must not hold up pre-spawn rejection.
    const interrupted = new Promise<never>((_, reject) => {
      abort = () => {
        controller.abort();
        reject(new MediaProcessError('GUARD'));
      };
      signal.addEventListener('abort', abort, { once: true });
      timer = setTimeout(() => {
        controller.abort();
        reject(new MediaProcessError('GUARD'));
      }, 5_000);
    });
    await Promise.race([interrupted, guard.check(controller.signal)]);
    if (signal.aborted) throw new MediaProcessError('GUARD');
  } catch {
    throw new MediaProcessError('GUARD');
  } finally {
    if (timer) clearTimeout(timer);
    signal.removeEventListener('abort', abort);
    controller.abort();
  }
}
