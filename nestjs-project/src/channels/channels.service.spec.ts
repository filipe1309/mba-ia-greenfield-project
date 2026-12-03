import { Test } from '@nestjs/testing';
import {
  DataSource,
  QueryFailedError,
  type EntityManager,
  type FindOneOptions,
  type DeepPartial,
} from 'typeorm';
import { ChannelsService } from './channels.service';
import { Channel } from './entities/channel.entity';

type ManagerMock = {
  findOne: jest.Mock<
    Promise<Channel | null>,
    [typeof Channel, FindOneOptions<Channel>]
  >;
  create: jest.Mock<Channel, [typeof Channel, DeepPartial<Channel>]>;
  save: jest.Mock<Promise<Channel>, [Channel]>;
};

function makeManager(overrides: Partial<ManagerMock> = {}): ManagerMock {
  return {
    findOne: jest.fn<
      ReturnType<ManagerMock['findOne']>,
      Parameters<ManagerMock['findOne']>
    >(),
    create: jest.fn<
      ReturnType<ManagerMock['create']>,
      Parameters<ManagerMock['create']>
    >(),
    save: jest.fn<
      ReturnType<ManagerMock['save']>,
      Parameters<ManagerMock['save']>
    >(),
    ...overrides,
  };
}

function makeChannel(nickname: string): Channel {
  const c = new Channel();
  c.id = 'uuid';
  c.nickname = nickname;
  c.name = nickname;
  c.user_id = 'user-id';
  c.description = null;
  c.created_at = new Date();
  c.updated_at = new Date();
  return c;
}

function makeUniqueError(): QueryFailedError {
  return new QueryFailedError(
    'INSERT',
    [],
    Object.assign(new Error(), {
      code: '23505',
      detail: 'Key (nickname)=(abc) already exists.',
    }),
  );
}

async function makeService(manager: ManagerMock): Promise<ChannelsService> {
  const module = await Test.createTestingModule({
    providers: [
      ChannelsService,
      {
        provide: DataSource,
        useValue: {
          transaction: jest.fn(
            (cb: (manager: EntityManager) => Promise<Channel>) =>
              cb(manager as unknown as EntityManager),
          ),
        },
      },
    ],
  }).compile();
  return module.get(ChannelsService);
}

describe('ChannelsService', () => {
  describe('findByUserId', () => {
    async function lookupService() {
      const findOne = jest.fn<
        Promise<Channel | null>,
        [FindOneOptions<Channel>]
      >();
      const getRepository = jest.fn().mockReturnValue({ findOne });
      const module = await Test.createTestingModule({
        providers: [
          ChannelsService,
          { provide: DataSource, useValue: { getRepository } },
        ],
      }).compile();
      const service = module.get(ChannelsService);
      return { service, findOne, getRepository, module };
    }
    it('queries only the supplied user and returns a typed channel', async () => {
      const { service, findOne, getRepository, module } = await lookupService();
      const channel = makeChannel('owner');
      findOne.mockResolvedValue(channel);
      try {
        expect(await service.findByUserId('user-id')).toBe(channel);
        expect(getRepository).toHaveBeenCalledWith(Channel);
        expect(findOne).toHaveBeenCalledWith({ where: { user_id: 'user-id' } });
      } finally {
        await module.close();
      }
    });
    it('returns null without a query for an absent identity', async () => {
      const { service, getRepository, module } = await lookupService();
      try {
        expect(
          await service.findByUserId(undefined as unknown as string),
        ).toBeNull();
        expect(await service.findByUserId('')).toBeNull();
        expect(getRepository).not.toHaveBeenCalled();
      } finally {
        await module.close();
      }
    });
    it('propagates lookup failures instead of hiding infrastructure errors', async () => {
      const { service, findOne, module } = await lookupService();
      const error = new Error('Connection lost');
      findOne.mockRejectedValue(error);
      try {
        await expect(service.findByUserId('user-id')).rejects.toBe(error);
      } finally {
        await module.close();
      }
    });
  });
  describe('createChannel', () => {
    it('derives nickname from email prefix and saves when no collision', async () => {
      const channel = makeChannel('test');
      const manager = makeManager({
        findOne: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockReturnValue(channel),
        save: jest.fn().mockResolvedValue(channel),
      });
      const service = await makeService(manager);

      const result = await service.createChannel('user-id', 'test@example.com');

      expect(manager.findOne).toHaveBeenCalledWith(Channel, {
        where: { nickname: 'test' },
      });
      expect(manager.save).toHaveBeenCalledTimes(1);
      expect(result.nickname).toBe('test');
    });

    it('retries with suffix when pre-check finds existing nickname', async () => {
      const colliding = makeChannel('john');
      const resolved = makeChannel('john_abc');
      const manager = makeManager({
        findOne: jest
          .fn()
          .mockResolvedValueOnce(colliding)
          .mockResolvedValueOnce(null),
        create: jest.fn().mockReturnValue(resolved),
        save: jest.fn().mockResolvedValue(resolved),
      });
      const service = await makeService(manager);

      const result = await service.createChannel('user-id', 'john@example.com');

      expect(manager.findOne).toHaveBeenCalledTimes(2);
      expect(manager.save).toHaveBeenCalledTimes(1);
      expect(result.nickname).toMatch(/^john_[a-z0-9]{3}$/);
    });

    it('retries with suffix on concurrent unique constraint violation', async () => {
      const resolved = makeChannel('alice_abc');
      const manager = makeManager({
        findOne: jest
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null),
        create: jest.fn().mockReturnValue(resolved),
        save: jest
          .fn()
          .mockRejectedValueOnce(makeUniqueError())
          .mockResolvedValueOnce(resolved),
      });
      const service = await makeService(manager);

      const result = await service.createChannel(
        'user-id',
        'alice@example.com',
      );

      expect(manager.save).toHaveBeenCalledTimes(2);
      expect(result.nickname).toMatch(/^alice/);
    });

    it('throws after exhausting max retries', async () => {
      const existing = makeChannel('bob');
      const manager = makeManager({
        findOne: jest.fn().mockResolvedValue(existing),
        create: jest.fn(),
        save: jest.fn(),
      });
      const service = await makeService(manager);

      await expect(
        service.createChannel('user-id', 'bob@example.com'),
      ).rejects.toThrow(
        'Nickname conflict could not be resolved after max retries',
      );
    });

    it('re-throws non-unique-constraint errors immediately', async () => {
      const unexpectedError = new Error('Connection lost');
      const channel = makeChannel('carol');
      const manager = makeManager({
        findOne: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockReturnValue(channel),
        save: jest.fn().mockRejectedValue(unexpectedError),
      });
      const service = await makeService(manager);

      await expect(
        service.createChannel('user-id', 'carol@example.com'),
      ).rejects.toThrow('Connection lost');
      expect(manager.save).toHaveBeenCalledTimes(1);
    });
  });
});
