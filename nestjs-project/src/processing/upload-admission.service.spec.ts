import { Test, type TestingModule } from '@nestjs/testing';
import { Global, Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ResourceAdmissionService } from './resource-admission.service';
import { FilesystemCapacityService } from './filesystem-capacity.service';
import { RESOURCE_TARGETS } from './resource-admission.types';
import { ResourceAdmissionModule } from './resource-admission.module';

@Global()
@Module({
  providers: [
    {
      provide: DataSource,
      useValue: {
        options: { type: 'postgres' },
        entityMetadatas: [],
        getRepository: jest.fn().mockReturnValue({}),
        transaction: jest.fn(),
      },
    },
  ],
  exports: [DataSource],
})
class AdmissionDatabaseStubModule {}

describe('ResourceAdmissionService', () => {
  let module: TestingModule;
  let service: ResourceAdmissionService;
  const capacity = { inspect: jest.fn() };
  const manager = { query: jest.fn() };
  const database = {
    transaction: jest.fn((work: (value: typeof manager) => unknown) =>
      Promise.resolve(work(manager)),
    ),
  };
  const target = {
    name: 'storage',
    path: '/owned/storage',
    deviceGroup: 'host-media',
    expectedDevice: '169',
    expectedUid: 1000,
    budget: 'host' as const,
    initialAvailableBytes: 60n * 1024n ** 3n,
    otherGrowthBytes: 0n,
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    capacity.inspect.mockResolvedValue({
      device: '169',
      uid: 1000,
      availableBytes: 60n * 1024n ** 3n,
    });
    manager.query.mockImplementation((sql: string) => {
      if (sql.includes('SUM')) return Promise.resolve([{ growth: '0' }]);
      if (sql.includes('INSERT'))
        return Promise.resolve([
          { id: 'reservation', fence: '1', device_group: 'host-media' },
        ]);
      return Promise.resolve([]);
    });
    module = await Test.createTestingModule({
      providers: [
        ResourceAdmissionService,
        { provide: DataSource, useValue: database },
        { provide: FilesystemCapacityService, useValue: capacity },
        { provide: RESOURCE_TARGETS, useValue: [target] },
      ],
    }).compile();
    service = module.get(ResourceAdmissionService);
  });
  afterEach(async () => {
    await module.close();
  });

  it('reserves fixture growth under a device advisory lock before handing out an I/O claim', async () => {
    await expect(service.reserveFixture('storage', 32n)).resolves.toMatchObject(
      { id: 'reservation', fence: '1' },
    );
    const statements = manager.query.mock.calls.map(([sql]) => sql as string);
    expect(statements[0]).toContain('pg_advisory_xact_lock');
    expect(statements.find((sql) => sql.includes('SUM'))).not.toContain(
      'lease_until >',
    );
    expect(statements.find((sql) => sql.includes('SUM'))).toContain(
      'materialized_bytes',
    );
  });

  it('fails closed with recoverable STORAGE_UNAVAILABLE and performs no insert when F cannot cover H', async () => {
    capacity.inspect.mockResolvedValue({
      device: '169',
      uid: 1000,
      availableBytes: 1024n,
    });
    await expect(service.reserveFixture('storage', 32n)).rejects.toMatchObject({
      errorCode: 'STORAGE_UNAVAILABLE',
      httpStatus: 503,
    });
    expect(
      manager.query.mock.calls.some(([sql]) =>
        (sql as string).includes('INSERT'),
      ),
    ).toBe(false);
  });

  it.each([0n, -1n])(
    'rejects invalid fixture growth %s before any transaction',
    async (bytes) => {
      await expect(service.reserveFixture('storage', bytes)).rejects.toThrow();
      expect(database.transaction).not.toHaveBeenCalled();
    },
  );

  it('uses exact bigint arithmetic past Number.MAX_SAFE_INTEGER and ceiling ten percent F0', async () => {
    target.initialAvailableBytes = 90071992547409931n;
    capacity.inspect.mockResolvedValue({
      device: '169',
      uid: 1000,
      availableBytes: 9007199254740993n,
    });
    await expect(service.reserveFixture('storage', 1n)).rejects.toMatchObject({
      errorCode: 'STORAGE_UNAVAILABLE',
    });
    target.initialAvailableBytes = 60n * 1024n ** 3n;
  });

  it('charges H once for aliases of the same physical device', async () => {
    const aliasModule = await Test.createTestingModule({
      providers: [
        ResourceAdmissionService,
        { provide: DataSource, useValue: database },
        { provide: FilesystemCapacityService, useValue: capacity },
        {
          provide: RESOURCE_TARGETS,
          useValue: [
            target,
            { ...target, name: 'fixtures', path: '/owned/fixtures' },
          ],
        },
      ],
    }).compile();
    try {
      // H=6GiB; doubling H would deny this request.
      capacity.inspect.mockResolvedValue({
        device: '169',
        uid: 1000,
        availableBytes: 7n * 1024n ** 3n,
      });
      await expect(
        aliasModule
          .get(ResourceAdmissionService)
          .reserveFixture('fixtures', 1024n),
      ).resolves.toHaveProperty('id');
      expect(capacity.inspect).toHaveBeenCalledTimes(2);
    } finally {
      await aliasModule.close();
    }
  });

  it('counts unresolved/stale nonmaterialized growth and separate services envelope against current F', async () => {
    target.otherGrowthBytes = 1024n ** 3n;
    manager.query.mockImplementation((sql: string) => {
      if (sql.includes('SUM'))
        return Promise.resolve([{ growth: (1024n ** 3n).toString() }]);
      return Promise.resolve([]);
    });
    capacity.inspect.mockResolvedValue({
      device: '169',
      uid: 1000,
      availableBytes: 8n * 1024n ** 3n,
    });
    await expect(service.reserveFixture('storage', 1n)).rejects.toMatchObject({
      errorCode: 'STORAGE_UNAVAILABLE',
    });
    target.otherGrowthBytes = 0n;
  });

  it('propagates database failures rather than disguising them as quota denial', async () => {
    const failure = new Error('DB unavailable');
    manager.query.mockRejectedValueOnce(failure);
    await expect(service.reserveFixture('storage', 32n)).rejects.toBe(failure);
  });

  it('maps statfs failures to recoverable storage denial without writing a reservation', async () => {
    capacity.inspect.mockRejectedValueOnce(new Error('EIO'));
    await expect(service.reserveFixture('storage', 32n)).rejects.toMatchObject({
      errorCode: 'STORAGE_UNAVAILABLE',
    });
    expect(
      manager.query.mock.calls.some(([sql]) =>
        (sql as string).includes('INSERT'),
      ),
    ).toBe(false);
  });

  it.each([
    { expectedUid: 0 },
    { initialAvailableBytes: 0n },
    { otherGrowthBytes: -1n },
  ])(
    'rejects invalid preflight configuration %s without starting consumers',
    (change) => {
      expect(
        () =>
          new ResourceAdmissionService(
            database as unknown as DataSource,
            capacity as unknown as FilesystemCapacityService,
            [{ ...target, ...change }],
          ),
      ).toThrow();
    },
  );

  it('rejects duplicate budgets for a physical device and conflicting F0 per logical group', () => {
    for (const change of [
      { deviceGroup: 'second-ledger' },
      { initialAvailableBytes: 1n },
      { budget: 'vm' as const },
    ]) {
      expect(
        () =>
          new ResourceAdmissionService(
            database as unknown as DataSource,
            capacity as unknown as FilesystemCapacityService,
            [target, { ...target, name: 'alias', ...change }],
          ),
      ).toThrow();
    }
  });

  it('exports the admission foundation through existing persistence providers without bootstrap or I/O', async () => {
    const foundation = await Test.createTestingModule({
      imports: [
        AdmissionDatabaseStubModule,
        ResourceAdmissionModule.register([target]),
      ],
    }).compile();
    try {
      expect(foundation.get(ResourceAdmissionService)).toBeInstanceOf(
        ResourceAdmissionService,
      );
      const stub = foundation.get<{ transaction: jest.Mock }>(DataSource);
      expect(stub.transaction).not.toHaveBeenCalled();
    } finally {
      await foundation.close();
    }
  });
});
