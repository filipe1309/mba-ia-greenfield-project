import { Injectable } from '@nestjs/common';
import { PHASE03_DEFAULTS as defaults } from '../config/phase03.constants';

@Injectable()
export class WorkerLifecycleService {
  async bounded<T>(operation: Promise<T>, milliseconds: number): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        operation,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            reject(new Error('Worker deadline exceeded'));
          }, milliseconds);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async shutdown(
    drain: () => Promise<void>,
    cancel: () => Promise<void>,
    close: () => Promise<void>,
  ): Promise<void> {
    let drainError: Error | undefined;
    try {
      await this.bounded(drain(), defaults.drainSeconds * 1000);
    } catch (error) {
      drainError =
        error instanceof Error
          ? error
          : new Error('Worker drain failed', { cause: error });
      // Real SI15 cancellation owns TERM -> KILL5s and close confirmation.
      await this.bounded(cancel(), defaults.killGraceSeconds * 2000);
    }
    await this.bounded(close(), 5000);
    if (drainError) throw drainError;
  }
}
