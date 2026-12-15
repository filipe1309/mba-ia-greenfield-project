import { Test, type TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { FilesystemCapacityService } from '../processing/filesystem-capacity.service';
import { RESOURCE_TARGETS } from '../processing/resource-admission.types';
import { ProcessingWriterRegistryService } from './processing-writer-registry.service';
import { ProcessingWriterRegistryModule } from './processing-writer-registry.module';

// SOURCE OFFLINE: authored before module/extra guard implementation; not run.
describe('ProcessingWriterRegistryService boundaries', () => {
  let module: TestingModule;
  const db = { transaction: jest.fn() };
  beforeAll(async () => {
    module = await Test.createTestingModule({
      providers: [
        ProcessingWriterRegistryService,
        { provide: DataSource, useValue: db },
        {
          provide: FilesystemCapacityService,
          useValue: { inspect: jest.fn() },
        },
        {
          provide: RESOURCE_TARGETS,
          useValue: [
            {
              name: 'scratch',
              path: '/scratch',
              deviceGroup: 'scratch',
              expectedDevice: '42',
              expectedUid: 1000,
              budget: 'host',
              initialAvailableBytes: 100000000000n,
              otherGrowthBytes: 1n,
            },
          ],
        },
      ],
    }).compile();
  });
  afterAll(async () => {
    await module?.close();
  });

  it('should reject malformed handles before any persistence call', async () => {
    const registry = module.get(ProcessingWriterRegistryService);
    await expect(
      registry.inspect({ anchorId: 'foreign', binding: {} as never }),
    ).rejects.toThrow();
    expect(db.transaction).not.toHaveBeenCalled();
  });

  it('should provide no default runtime registration and refuse opt-in before generated migration verification', async () => {
    const disabled = await Test.createTestingModule({
      imports: [ProcessingWriterRegistryModule],
    }).compile();
    expect(() => disabled.get(ProcessingWriterRegistryService)).toThrow();
    expect(() => ProcessingWriterRegistryModule.register()).toThrow(
      'CLI-generated processing binding migration is not qualified',
    );
    await disabled.close();
  });
});
