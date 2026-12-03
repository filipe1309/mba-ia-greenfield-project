import { EventEmitter } from 'node:events';
import { request, type ClientRequest, type IncomingMessage } from 'node:http';
import { publicRequest, StorageTestWriters } from './storage-test-writers';

jest.mock('node:http', () => ({ request: jest.fn() }));

describe('StorageTestWriters', () => {
  let req: EventEmitter & {
    end: jest.Mock;
    setTimeout: jest.Mock;
    destroy: jest.Mock;
  };
  let response: ((res: IncomingMessage) => void) | undefined;
  let writers: StorageTestWriters;

  beforeEach(() => {
    writers = new StorageTestWriters();
    req = Object.assign(new EventEmitter(), {
      end: jest.fn(),
      setTimeout: jest.fn(),
      destroy: jest.fn(),
    });
    jest.mocked(request).mockImplementation((_options, callback) => {
      response = typeof callback === 'function' ? callback : undefined;
      return req as unknown as ClientRequest;
    });
  });

  it.each(['request', 'response'] as const)(
    'drains observed close after %s error before cleanup/release',
    async (source) => {
      const result = publicRequest(
        writers,
        'http://localhost:9000/owned?secret=do-not-log',
        'PUT',
        Buffer.from('abc'),
      );
      const failed = expect(result).rejects.toThrow(/Public storage/);
      if (source === 'request') req.emit('error', new Error('secret URL'));
      else {
        const res = new EventEmitter();
        response?.(res as IncomingMessage);
        res.emit('error', new Error('secret URL'));
      }
      await failed;
      const cleanup = jest.fn(() => Promise.resolve());
      const release = jest.fn(() => Promise.resolve());
      const reconciled = writers.reconcile(cleanup, release, Date.now() + 1000);
      await Promise.resolve();
      await Promise.resolve();
      expect(cleanup).not.toHaveBeenCalled();
      req.emit('close');
      await reconciled;
      expect(cleanup).toHaveBeenCalledTimes(1);
      expect(release).toHaveBeenCalledTimes(1);
    },
  );

  it('drains every started writer in finally when concurrent abort rejects', async () => {
    const closed = new Promise<void>((resolve) => req.once('close', resolve));
    writers.track(closed);
    const cleanup = jest.fn(() => Promise.resolve());
    const release = jest.fn(() => Promise.resolve());
    const aborted = (async () => {
      try {
        await Promise.reject(new Error('abort failed'));
      } finally {
        await writers.reconcile(cleanup, release, Date.now() + 1000);
      }
    })();
    const failed = expect(aborted).rejects.toThrow('abort failed');
    await Promise.resolve();
    await Promise.resolve();
    expect(cleanup).not.toHaveBeenCalled();
    req.emit('close');
    await failed;
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('retains claims and throws a sanitized deadline diagnostic without observed close even if objects are absent', async () => {
    writers.track(new Promise<void>(() => undefined));
    const cleanup = jest.fn(() => Promise.resolve());
    const release = jest.fn(() => Promise.resolve());
    await expect(
      writers.reconcile(cleanup, release, Date.now() + 10),
    ).rejects.toThrow('Retained storage claims: writer closure deadline');
    expect(cleanup).not.toHaveBeenCalled();
    expect(release).not.toHaveBeenCalled();
  });

  it('retains claims on abort/reconciliation failure and never leaks the upstream error', async () => {
    writers.track(Promise.resolve());
    const release = jest.fn(() => Promise.resolve());
    await expect(
      writers.reconcile(
        () => Promise.reject(new Error('https://secret.invalid?token=private')),
        release,
        Date.now() + 1000,
      ),
    ).rejects.toThrow('Retained storage claims: cleanup failed');
    expect(release).not.toHaveBeenCalled();
  });

  it('waits for all writers, not just the last started PUT', async () => {
    let firstClosed!: () => void;
    writers.track(
      new Promise<void>((resolve) => {
        firstClosed = resolve;
      }),
    );
    writers.track(Promise.resolve());
    const cleanup = jest.fn(() => Promise.resolve());
    const release = jest.fn(() => Promise.resolve());
    const done = writers.reconcile(cleanup, release, Date.now() + 1000);
    await Promise.resolve();
    expect(cleanup).not.toHaveBeenCalled();
    firstClosed();
    await done;
    expect(release).toHaveBeenCalledWith({
      localWriterClosed: true,
      externalWritesStopped: true,
      filesReconciled: true,
      abortConfirmed: true,
      partsAbsent: true,
      materializedBytes: 0n,
    });
  });

  it('uses the shared deadline for hung cleanup and never releases later', async () => {
    writers.track(Promise.resolve());
    let finishCleanup!: () => void;
    const release = jest.fn(() => Promise.resolve());
    await expect(
      writers.reconcile(
        () =>
          new Promise<void>((resolve) => {
            finishCleanup = resolve;
          }),
        release,
        Date.now() + 10,
      ),
    ).rejects.toThrow('Retained storage claims: cleanup failed');
    finishCleanup();
    await Promise.resolve();
    expect(release).not.toHaveBeenCalled();
  });
});
