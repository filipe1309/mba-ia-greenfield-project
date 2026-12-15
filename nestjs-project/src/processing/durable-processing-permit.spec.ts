import { DurableProcessingPermit } from './durable-processing-permit';
import { buildEncodeCommand } from '../media/media-commands';
import { parseProcessingBinding } from '../videos/processing-binding';
import type { ProcessingRegistryHandle } from '../videos/processing-writer-registry.service';
import type { DurableProcessingRegistry } from './durable-processing-permit';

// Tests FIRST, NOT RUN. Registry fake is a service boundary, not SQL proof.
describe('DurableProcessingPermit', () => {
  function fixture() {
    const attemptId = '33333333-3333-4333-8333-333333333333';
    const payload = {
      version: 1 as const,
      videoId: '11111111-1111-4111-8111-111111111111',
      outboxId: '22222222-2222-4222-8222-222222222222',
      generation: 1,
      originalKey: 'original/video',
    };
    const binding = parseProcessingBinding({
      version: 1,
      attemptId,
      payload,
      execution: null,
      workspace: {
        root: '/scratch',
        cwd: `/scratch/${attemptId}`,
        uid: 1000,
        device: '42',
      },
      source: {
        bucket: 'private',
        key: payload.originalKey,
        etag: 'opaque',
        bytes: '3',
        metadata: {
          'video-id': payload.videoId,
          'session-id': '44444444-4444-4444-8444-444444444444',
          generation: '1',
          'declared-size': '3',
        },
      },
      limits: { input: '3', mp4: '1000', jpeg: '2097152' },
      writers: [],
      reservations: [
        {
          id: '55555555-5555-4555-8555-555555555555',
          deviceGroup: 'disk',
          fence: '1',
          bytes: '10000000',
        },
      ],
    });
    const handle = { anchorId: binding.reservations[0].id, binding };
    const registry: DurableProcessingRegistry = {
      bindExecution: jest.fn((value, execution) =>
        Promise.resolve({
          ...value,
          binding: { ...value.binding, execution },
        }),
      ),
      check: jest.fn(() => Promise.resolve(undefined)),
      heartbeat: jest.fn((value) => Promise.resolve(value)),
      register: jest.fn((value) => Promise.resolve(value)),
      record: jest.fn((value) => Promise.resolve(value)),
      bindUpload: jest.fn((value) => Promise.resolve(value)),
    };
    const transport = { observe: jest.fn(() => Promise.resolve(undefined)) };
    const permit = new DurableProcessingPermit(registry, handle, transport);
    return { permit, registry, binding, payload, transport };
  }

  it('should require execution binding and exact staged source identity before registration', async () => {
    const f = fixture();
    const claim = { payload: f.payload, fence: '2', attempt: 1 };
    const request = {
      execution: claim,
      cwd: f.binding.workspace.cwd,
      key: f.binding.source.key,
      etag: 'opaque',
      metadata: f.binding.source.metadata,
      expectedBytes: 3n,
      reservedBytes: 3n,
      signal: new AbortController().signal,
      deadline: Date.now() + 10000,
    };
    await expect(f.permit.source.register(request)).rejects.toThrow();
    await f.permit.bind(claim);
    await expect(
      f.permit.source.register({ ...request, etag: 'changed' }),
    ).rejects.toThrow();
    const registration = await f.permit.source.register(request);
    expect(f.registry.register).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ role: 'source', cap: '3' }),
    );
    await registration.record({
      writtenBytes: 3n,
      localClosed: true,
      sourceClosed: true,
      complete: true,
    });
    expect(f.registry.record).toHaveBeenCalledWith(
      expect.anything(),
      'source',
      {
        bytes: '3',
        localClosed: true,
        transportClosed: true,
        complete: true,
        remoteUncertain: false,
        abortAcknowledged: false,
      },
    );
    await f.permit.close();
  });

  it('should serialize returned handles and poison further I/O after an ambiguous mutation ACK', async () => {
    const f = fixture();
    let current: ProcessingRegistryHandle | undefined;
    jest
      .mocked(f.registry.bindExecution)
      .mockImplementationOnce((handle, execution) => {
        current = { ...handle, binding: { ...handle.binding, execution } };
        return Promise.resolve(current);
      });
    await f.permit.bind({ payload: f.payload, fence: '2', attempt: 1 });
    await f.permit.check(new AbortController().signal);
    expect(f.registry.check).toHaveBeenLastCalledWith(current);
    jest
      .mocked(f.registry.register)
      .mockRejectedValueOnce(new Error('lost ACK'));
    const command = buildEncodeCommand(
      f.binding.workspace.cwd,
      0,
      null,
      0,
      1,
      1000n,
    );
    await expect(
      f.permit.run(
        command,
        { run: jest.fn() },
        { size: jest.fn() },
        new AbortController().signal,
      ),
    ).rejects.toThrow();
    await expect(
      f.permit.check(new AbortController().signal),
    ).rejects.toThrow();
    expect(f.registry.record).not.toHaveBeenCalled();
    await f.permit.close();
  });
});
