import { Global, Module, type DynamicModule } from '@nestjs/common';

// Created by the entrypoint BEFORE Nest provider construction. Resource
// factories must register disposal BEFORE starting initialization, including
// future media providers. A failed Nest bootstrap need not return an app.
export class WorkerStartupOwnership {
  private readonly disposers: Array<() => Promise<void>> = [];
  private closing = false;
  private closed?: Promise<void>;

  stop(): void {
    this.closing = true;
  }

  own(dispose: () => Promise<void>): void {
    if (this.closing) throw new Error('Worker startup stopped');
    this.disposers.push(dispose);
  }

  async close(): Promise<void> {
    this.stop();
    this.closed ??= this.dispose();
    await this.closed;
  }

  private async dispose(): Promise<void> {
    const errors: unknown[] = [];
    for (const dispose of this.disposers.reverse()) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          dispose(),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => {
              reject(new Error('Worker owned cleanup deadline'));
            }, 5000);
          }),
        ]);
      } catch (error) {
        errors.push(error);
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
    if (errors.length) throw new Error('Worker owned cleanup failed');
  }
}

@Global()
@Module({})
export class WorkerOwnershipModule {
  static register(ownership: WorkerStartupOwnership): DynamicModule {
    return {
      module: WorkerOwnershipModule,
      providers: [{ provide: WorkerStartupOwnership, useValue: ownership }],
      exports: [WorkerStartupOwnership],
    };
  }
}
