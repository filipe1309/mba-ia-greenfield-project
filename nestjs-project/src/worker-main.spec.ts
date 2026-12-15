import { Module, type INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { bootstrapWorker, runWorker } from './worker-main';
import { WorkerModule } from './processing/worker.module';
import { WorkerStartupOwnership } from './processing/worker-ownership';
import { LeanMediaProcessor } from './processing/lean-media-processor';
import { MEDIA_PROCESSOR } from './processing/processing-media';
import { LeanMediaModule } from './processing/lean-media.module';
import { MODULE_METADATA } from '@nestjs/common/constants';
import { WorkerRuntimeService } from './processing/worker-runtime.service';

@Module({})
class TestMediaModule {}

// No real Nest context/DB/Redis or process exit; authored first, NOT executed.
describe('worker startup ownership', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });
  it('should wire the production media provider and retain the explicit helper composition guard', () => {
    expect(() => WorkerModule.register()).toThrow('SI15 media processor');
    const providers: unknown[] = Reflect.getMetadata(
      MODULE_METADATA.PROVIDERS,
      LeanMediaModule,
    ) as unknown[];
    expect(providers).toContainEqual({
      provide: MEDIA_PROCESSOR,
      useExisting: LeanMediaProcessor,
    });
  });
  it('should propagate a Nest context creation failure and remove startup ownership', async () => {
    jest.useFakeTimers();
    const previous = process.listenerCount('SIGTERM');
    const create = jest
      .spyOn(NestFactory, 'createApplicationContext')
      .mockRejectedValue(new Error('offline startup boundary'));
    await expect(bootstrapWorker()).rejects.toThrow('offline startup boundary');
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]?.[0]).toMatchObject({ module: WorkerModule });
    expect(create.mock.calls[0]?.[0]).toHaveProperty(
      'imports',
      expect.arrayContaining([LeanMediaModule]),
    );
    expect(create.mock.calls[0]?.[1]).toEqual({
      abortOnError: false,
      logger: false,
    });
    expect(process.listenerCount('SIGTERM')).toBe(previous);
    expect(jest.getTimerCount()).toBe(0);
  });
  it('should bootstrap lean composition, await the runtime and close the standalone context', async () => {
    jest.useFakeTimers();
    const previousTerm = process.listenerCount('SIGTERM');
    const previousInt = process.listenerCount('SIGINT');
    const runtime = {
      wait: jest.fn<Promise<void>, []>().mockResolvedValue(undefined),
      requestStop: jest.fn(),
    };
    const get = jest.fn().mockReturnValue(runtime);
    const close = jest.fn<Promise<void>, []>().mockResolvedValue(undefined);
    const create = jest
      .spyOn(NestFactory, 'createApplicationContext')
      .mockResolvedValue({
        get,
        close,
      } as unknown as INestApplicationContext);

    await bootstrapWorker();

    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]?.[0]).toMatchObject({ module: WorkerModule });
    expect(create.mock.calls[0]?.[0]).toHaveProperty(
      'imports',
      expect.arrayContaining([LeanMediaModule]),
    );
    expect(create.mock.calls[0]?.[1]).toEqual({
      abortOnError: false,
      logger: false,
    });
    expect(get).toHaveBeenCalledWith(WorkerRuntimeService);
    expect(runtime.wait).toHaveBeenCalledTimes(1);
    expect(runtime.requestStop).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
    expect(process.listenerCount('SIGTERM')).toBe(previousTerm);
    expect(process.listenerCount('SIGINT')).toBe(previousInt);
    expect(jest.getTimerCount()).toBe(0);
  });
  it.each(['startup', 'runtime'] as const)(
    'should preserve stop ownership during %s',
    async (phase) => {
      jest.useFakeTimers();
      const previousTerm = process.listenerCount('SIGTERM');
      const previousInt = process.listenerCount('SIGINT');
      const runtime = {
        requestStop: jest.fn(),
        wait: jest.fn((): Promise<void> => {
          if (phase === 'runtime') process.emit('SIGTERM');
          return Promise.resolve();
        }),
      };
      const context = await Test.createTestingModule({
        providers: [{ provide: WorkerRuntimeService, useValue: runtime }],
      }).compile();
      const close = jest.spyOn(context, 'close');
      jest
        .spyOn(NestFactory, 'createApplicationContext')
        .mockImplementation(() => {
          if (phase === 'startup') process.emit('SIGTERM');
          return Promise.resolve(context);
        });

      await bootstrapWorker();

      expect(runtime.wait).toHaveBeenCalledTimes(1);
      expect(runtime.requestStop).toHaveBeenCalledTimes(2);
      expect(close).toHaveBeenCalledTimes(1);
      expect(process.listenerCount('SIGTERM')).toBe(previousTerm);
      expect(process.listenerCount('SIGINT')).toBe(previousInt);
      expect(jest.getTimerCount()).toBe(0);
    },
  );
  it('should install signal ownership before initialization and close a resource on failed partial startup', async () => {
    jest.useFakeTimers();
    const ownership = new WorkerStartupOwnership();
    const close = jest.fn<Promise<void>, []>().mockResolvedValue(undefined);
    const previous = process.listenerCount('SIGTERM');
    jest
      .spyOn(NestFactory, 'createApplicationContext')
      .mockImplementation(() => {
        expect(process.listenerCount('SIGTERM')).toBe(previous + 1);
        ownership.own(close);
        return Promise.reject(
          new Error('bootstrap hook failed after DB opened'),
        );
      });
    await expect(runWorker(TestMediaModule, ownership)).rejects.toThrow(
      'bootstrap hook failed',
    );
    expect(close).toHaveBeenCalledTimes(1);
    expect(process.listenerCount('SIGTERM')).toBe(previous);
    expect(jest.getTimerCount()).toBe(0);
  });
  it('should attempt all owned cleanup even when context.close and one owned disposer reject', async () => {
    jest.useFakeTimers();
    const ownership = new WorkerStartupOwnership();
    const close = jest.fn<Promise<void>, []>().mockResolvedValue(undefined);
    ownership.own(close);
    ownership.own(() => Promise.reject(new Error('one disposer failed')));
    jest.spyOn(NestFactory, 'createApplicationContext').mockResolvedValue({
      get: () => {
        throw new Error('runtime lookup failed');
      },
      close: jest.fn().mockRejectedValue(new Error('context close failed')),
    } as unknown as INestApplicationContext);
    await expect(runWorker(TestMediaModule, ownership)).rejects.toThrow();
    expect(close).toHaveBeenCalledTimes(1);
    // Failed cleanup retains its process watchdog, never a false clean shutdown.
    expect(jest.getTimerCount()).toBe(1);
    jest.clearAllTimers();
  });
  it('should reject late resource initialization after ownership starts closing', async () => {
    const ownership = new WorkerStartupOwnership();
    await ownership.close();
    expect(() => ownership.own(async () => {})).toThrow(
      'Worker startup stopped',
    );
  });
  it('should still attempt owned resource cleanup after context.close never settles', async () => {
    jest.useFakeTimers();
    const ownership = new WorkerStartupOwnership();
    const dispose = jest.fn<Promise<void>, []>().mockResolvedValue(undefined);
    ownership.own(dispose);
    jest.spyOn(NestFactory, 'createApplicationContext').mockResolvedValue({
      get: () => {
        throw new Error('partial startup');
      },
      close: () => new Promise<void>(() => {}),
    } as unknown as INestApplicationContext);
    const rejected = expect(
      runWorker(TestMediaModule, ownership),
    ).rejects.toThrow('Worker owned cleanup failed');
    await jest.advanceTimersByTimeAsync(75000);
    await rejected;
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(1);
    jest.clearAllTimers();
  });
  it('should continue to earlier owned resources after a later disposer hangs', async () => {
    jest.useFakeTimers();
    const ownership = new WorkerStartupOwnership();
    const earlier = jest.fn<Promise<void>, []>().mockResolvedValue(undefined);
    ownership.own(earlier);
    ownership.own(() => new Promise<void>(() => {}));
    const rejected = expect(ownership.close()).rejects.toThrow(
      'Worker owned cleanup failed',
    );
    await jest.advanceTimersByTimeAsync(5000);
    await rejected;
    expect(earlier).toHaveBeenCalledTimes(1);
  });
});
