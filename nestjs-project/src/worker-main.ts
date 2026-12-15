import {
  Logger,
  type INestApplicationContext,
  type Type,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PHASE03_DEFAULTS as defaults } from './config/phase03.constants';
import { WorkerModule } from './processing/worker.module';
import { WorkerRuntimeService } from './processing/worker-runtime.service';
import { WorkerStartupOwnership } from './processing/worker-ownership';
import { LeanMediaModule } from './processing/lean-media.module';

export async function bootstrapWorker(): Promise<void> {
  await runWorker(LeanMediaModule);
}

// Dedicated context helper for SI15's explicit provider composition. No HTTP
// listen(), AppModule, AuthModule, Swagger, or automatic API import.
export async function runWorker(
  mediaModule: Type<unknown>,
  ownership = new WorkerStartupOwnership(),
): Promise<void> {
  if (!mediaModule)
    throw new Error('SI15 media processor and admission provider required');
  let app: INestApplicationContext | undefined;
  let runtime: WorkerRuntimeService | undefined;
  let deadline: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  let stopping = false;
  const arm = (): void => {
    deadline ??= setTimeout(() => {
      process.exit(1);
    }, defaults.shutdownGraceSeconds * 1000);
  };
  const closeContext = async (): Promise<void> => {
    if (!app) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      // Leave time before the process watchdog to attempt independent owned
      // disposers even if a Nest shutdown hook never resolves.
      await Promise.race([
        app.close(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => {
              reject(new Error('Worker context close deadline'));
            },
            (defaults.shutdownGraceSeconds - 15) * 1000,
          );
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  };
  const stop = (): void => {
    stopping = true;
    ownership.stop();
    runtime?.requestStop();
    arm();
  };
  const closeOwnedResources = async (): Promise<void> => {
    stop();
    try {
      let failed = false;
      try {
        await closeContext();
      } catch {
        failed = true;
      }
      // Always attempt owned cleanup, including failed partial initialization.
      try {
        await ownership.close();
      } catch {
        failed = true;
      }
      if (failed) throw new Error('Worker owned cleanup failed');
      closed = true;
    } finally {
      process.removeListener('SIGTERM', stop);
      process.removeListener('SIGINT', stop);
      // Keep watchdog armed if closure failed: unresolved children must not
      // keep this process alive indefinitely or trigger automatic cleanup.
      if (closed && deadline) clearTimeout(deadline);
    }
  };
  // Watchdog and handlers cover provider construction and bootstrap hooks too.
  arm();
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
  try {
    const root = WorkerModule.register(mediaModule, ownership);
    app = await NestFactory.createApplicationContext(root, {
      abortOnError: false,
      logger: false,
    });
    const activeRuntime = app.get<WorkerRuntimeService>(WorkerRuntimeService);
    runtime = activeRuntime;
    if (stopping) activeRuntime.requestStop();
    else {
      clearTimeout(deadline);
      deadline = undefined;
    }
    await activeRuntime.wait();
  } finally {
    await closeOwnedResources();
  }
}

if (require.main === module) {
  void (async () => {
    try {
      await bootstrapWorker();
    } catch {
      new Logger('VideoWorker').error(
        'Worker startup or runtime failure; durable processing intent retained',
      );
      process.exitCode = 1;
    }
  })();
}
