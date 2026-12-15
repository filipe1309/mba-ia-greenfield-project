import { Test } from '@nestjs/testing';
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, open, realpath, type FileHandle } from 'node:fs/promises';
import { PassThrough, Readable } from 'node:stream';
import { EventEmitter } from 'node:events';
import type { ChildProcess } from 'node:child_process';
import {
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  HeadObjectCommand,
  type S3Client,
} from '@aws-sdk/client-s3';
import { DataSource } from 'typeorm';
import {
  WorkerSourceTransfer,
  type SourceTransferPermit,
} from '../storage/worker-source-transfer';
import {
  WorkerArtifactUpload,
  type ArtifactStorageCommand,
  type ArtifactWriterBinding,
  type ArtifactUploadPermit,
} from '../storage/worker-artifact-upload';
import { ProcessingFinalizerService } from '../videos/processing-finalizer.service';
import { MediaCore } from './media-core';
import { LocalMediaFiles } from './media-files';
import { MediaProcess, type MediaSpawn } from './media-process';

// Authored BEFORE the proof-binding fixes, NOT RUN. Real issuers/registries,
// core, filesystem adapter and finalizer composed; only kernel/SDK/runner/DB
// ports are simulated. NOT real media, filesystem, transport or PostgreSQL proof.
jest.mock('node:fs/promises', () => ({
  lstat: jest.fn(),
  open: jest.fn(),
  realpath: jest.fn(),
}));

describe('Media proof composition (offline, not run)', () => {
  const cwd = '/scratch/attempt';
  const claim = {
    payload: {
      version: 1 as const,
      videoId: '11111111-1111-4111-8111-111111111111',
      outboxId: '22222222-2222-4222-8222-222222222222',
      generation: 1,
      originalKey: 'original/video',
    },
    fence: '2',
    attempt: 1,
  };
  const sessionId = '33333333-3333-4333-8333-333333333333';
  const guard = { check: () => Promise.resolve(undefined) };
  const doc = JSON.stringify({
    format: {
      format_name: 'mov,mp4,m4a,3gp,3g2,mj2',
      duration: '0.04',
      tags: { major_brand: 'isom' },
    },
    streams: [
      {
        index: 0,
        codec_type: 'video',
        codec_name: 'h264',
        width: 320,
        height: 180,
        pix_fmt: 'yuv420p',
        sample_aspect_ratio: '1:1',
        avg_frame_rate: '25/1',
        field_order: 'progressive',
        profile: 'High',
        level: 30,
        disposition: { attached_pic: 0 },
      },
    ],
  });

  async function fixture(realRunner = false, encodeFailure = false) {
    let serial = 0n;
    type Entry = {
      bytes: Buffer;
      dev: bigint;
      ino: bigint;
      mtimeNs: bigint;
      ctimeNs: bigint;
    };
    const entries = new Map<string, Entry>();
    const put = (path: string, bytes: Buffer) => {
      entries.set(path, {
        bytes: Buffer.from(bytes),
        dev: 1n,
        ino: ++serial,
        mtimeNs: serial,
        ctimeNs: serial,
      });
    };
    const info = (entry: Entry) => ({
      ...entry,
      size: BigInt(entry.bytes.length),
      nlink: 1n,
      uid: BigInt(process.getuid!()),
      mode: 0o600n,
      isFile: () => true,
      isSymbolicLink: () => false,
    });
    jest.mocked(realpath).mockResolvedValue(cwd);
    jest.mocked(lstat).mockImplementation((path, options?) => {
      if (String(path) === cwd)
        return Promise.resolve({
          isDirectory: () => true,
          isSymbolicLink: () => false,
          uid: process.getuid!(),
          mode: 0o700,
        } as never);
      const entry = entries.get(String(path));
      if (!entry)
        return Promise.reject(
          Object.assign(new Error('missing'), { code: 'ENOENT' }),
        );
      return Promise.resolve(
        (options && typeof options === 'object' && options.bigint
          ? info(entry)
          : { ...info(entry), nlink: 1, size: entry.bytes.length }) as never,
      );
    });
    const closes = jest.fn(() => Promise.resolve(undefined));
    jest.mocked(open).mockImplementation((path, flags) => {
      const name = String(path);
      if (typeof flags === 'number' && flags & constants.O_CREAT) {
        if (entries.has(name) && flags & constants.O_EXCL)
          return Promise.reject(
            Object.assign(new Error('exists'), { code: 'EEXIST' }),
          );
        put(name, Buffer.alloc(0));
      }
      const entry = entries.get(name);
      if (!entry)
        return Promise.reject(
          Object.assign(new Error('missing'), { code: 'ENOENT' }),
        );
      return Promise.resolve({
        stat: (options?: { bigint?: boolean }) =>
          Promise.resolve(
            options?.bigint
              ? info(entry)
              : {
                  ...info(entry),
                  nlink: 1,
                  size: entry.bytes.length,
                  uid: process.getuid!(),
                  mode: 0o600,
                },
          ),
        read: (
          buffer: Buffer,
          offset: number,
          length: number,
          position: number,
        ) => {
          const bytesRead = Math.min(
            length,
            7,
            Math.max(0, entry.bytes.length - position),
          );
          entry.bytes.copy(buffer, offset, position, position + bytesRead);
          return Promise.resolve({ buffer, bytesRead });
        },
        write: (buffer: Buffer, offset: number, length: number) => {
          entry.bytes = Buffer.concat([
            entry.bytes,
            buffer.subarray(offset, offset + length),
          ]);
          entry.mtimeNs++;
          entry.ctimeNs++;
          return Promise.resolve({ buffer, bytesWritten: length });
        },
        close: closes,
      } as unknown as FileHandle);
    });
    const signal = new AbortController().signal;
    const metadata = {
      'video-id': claim.payload.videoId,
      'session-id': sessionId,
      generation: '1',
      'declared-size': '3',
    };
    const check = jest.fn(() => Promise.resolve(undefined));
    const sourcePermit: SourceTransferPermit = {
      register: () =>
        Promise.resolve({ check, record: () => Promise.resolve(undefined) }),
    };
    const sourceTransfer = new WorkerSourceTransfer(
      {
        send: () =>
          Promise.resolve({
            Body: Readable.from([Buffer.from('AAA')], { objectMode: false }),
            ContentLength: 3,
            ETag: 'opaque',
            Metadata: metadata,
            $metadata: { httpStatusCode: 200 },
          }),
      } as unknown as S3Client,
      'private',
    );
    const download = async () =>
      await sourceTransfer.download(
        {
          cwd,
          execution: claim,
          key: claim.payload.originalKey,
          etag: 'opaque',
          metadata,
          expectedBytes: 3n,
          reservedBytes: 3n,
          signal,
          deadline: Date.now() + 90_000,
        },
        sourcePermit,
      );
    const source = await download();
    const mp4 = Buffer.concat(
      ['ftyp', 'moov', 'mdat'].map((type) => {
        const box = Buffer.alloc(type === 'ftyp' ? 16 : 9);
        box.writeUInt32BE(box.length);
        box.write(type, 4);
        return box;
      }),
    );
    // Structural JPEG only; runner decode is a trusted simulated port here.
    const jpeg = Buffer.from([
      255, 216, 255, 192, 0, 11, 8, 0, 180, 1, 64, 1, 1, 17, 0, 255, 218, 0, 8,
      1, 1, 0, 0, 63, 0, 1, 255, 217,
    ]);
    const run = jest.fn((command: { kind: string }) => {
      if (command.kind === 'encode') put(`${cwd}/playback.mp4`, mp4);
      if (command.kind === 'thumbnail') put(`${cwd}/thumbnail.jpg`, jpeg);
      return Promise.resolve({ stdout: command.kind === 'probe' ? doc : '' });
    });
    const spawn: jest.MockedFunction<MediaSpawn> = jest.fn<
      ReturnType<MediaSpawn>,
      Parameters<MediaSpawn>
    >((file, args) => {
      const child = Object.assign(new EventEmitter(), {
        stdout: new PassThrough(),
        stderr: new PassThrough(),
        kill: jest.fn(() => true),
      });
      queueMicrotask(() => {
        const output = args.at(-1);
        const encoding =
          file === '/usr/bin/prlimit' && output === 'playback.mp4';
        if (encoding) put(`${cwd}/playback.mp4`, mp4);
        if (file === '/usr/bin/prlimit' && output === 'thumbnail.jpg')
          put(`${cwd}/thumbnail.jpg`, jpeg);
        if (file === '/usr/bin/ffprobe') child.stdout.write(doc);
        const code = encoding && encodeFailure ? 1 : 0;
        child.emit('exit', code, null);
        child.stdout.end();
        child.stderr.end();
        child.emit('close', code, null);
      });
      return child as unknown as ChildProcess;
    });
    const core = new MediaCore(
      realRunner ? new MediaProcess(spawn) : { run },
      new LocalMediaFiles(),
      new Set(['yuv420p']),
    );
    const normalization = {
      source,
      permit: sourcePermit,
      claim,
      outputAllocation: { mp4Bytes: 1_000n, jpegBytes: 100n },
    };
    let binding: Readonly<ArtifactWriterBinding>;
    const artifactPermit: ArtifactUploadPermit = {
      register: (value) => {
        binding = value;
        return Promise.resolve({
          check,
          bindUpload: () => Promise.resolve(undefined),
          observe: () => Promise.resolve(undefined),
          record: () => Promise.resolve(undefined),
        });
      },
    };
    const send = (command: ArtifactStorageCommand) => {
      if (command instanceof CreateMultipartUploadCommand)
        return Promise.resolve({
          UploadId: 'upload',
          Key: binding.key,
          Bucket: 'private',
        });
      if (command instanceof UploadPartCommand)
        return Promise.resolve({ ETag: 'part' });
      if (command instanceof CompleteMultipartUploadCommand)
        return Promise.resolve({
          ETag: 'final',
          Key: binding.key,
          Bucket: 'private',
        });
      if (command instanceof HeadObjectCommand)
        return Promise.resolve({
          ETag: 'final',
          ContentLength: Number(binding.expectedBytes),
          ContentType:
            binding.artifact === 'playback' ? 'video/mp4' : 'image/jpeg',
          Metadata: binding.metadata,
          $metadata: { httpStatusCode: 200 },
        });
      return Promise.reject(new Error('unexpected command'));
    };
    const uploader = new WorkerArtifactUpload(
      { send } as unknown as S3Client,
      'private',
    );
    const upload = async (artifact: 'playback' | 'thumbnail') => {
      const path = `${cwd}/${artifact === 'playback' ? 'playback.mp4' : 'thumbnail.jpg'}`;
      const entry = entries.get(path)!;
      return await uploader.upload(
        {
          cwd,
          artifact,
          execution: claim,
          videoId: claim.payload.videoId,
          sessionId,
          generation: 1,
          fence: '2',
          attemptId: '44444444-4444-4444-8444-444444444444',
          expectedBytes: BigInt(entry.bytes.length),
          reservedBytes: BigInt(entry.bytes.length),
          identity: info(entry),
          signal,
          deadline: Date.now() + 90_000,
        },
        artifactPermit,
      );
    };
    const transaction = jest.fn(() => Promise.resolve('committed'));
    const module = await Test.createTestingModule({
      providers: [
        ProcessingFinalizerService,
        { provide: DataSource, useValue: { transaction } },
      ],
    }).compile();
    return {
      entries,
      put,
      core,
      source,
      normalization,
      sourcePermit,
      artifactPermit,
      upload,
      download,
      run,
      spawn,
      closes,
      signal,
      module,
      transaction,
      finalizer: module.get(ProcessingFinalizerService),
    };
  }
  afterEach(() => jest.resetAllMocks());

  it('should compose real MediaCore and MediaProcess with genuine receipts and issued commands through qualification', async () => {
    const f = await fixture(true);
    try {
      const result = await f.core.normalize(f.normalization, guard, f.signal);
      expect(result.source).toBe(f.source);
      expect(f.run).not.toHaveBeenCalled();
      expect(f.spawn.mock.calls.map(([file]) => file)).toEqual([
        '/usr/bin/ffprobe',
        '/usr/bin/prlimit',
        '/usr/bin/ffmpeg',
        '/usr/bin/ffprobe',
        '/usr/bin/prlimit',
        '/usr/bin/ffmpeg',
      ]);
      expect(f.spawn.mock.calls[1]?.[1].slice(0, 3)).toEqual([
        '--fsize=1000:1000',
        '--',
        '/usr/bin/ffmpeg',
      ]);
      expect(f.spawn.mock.calls[4]?.[1].slice(0, 3)).toEqual([
        '--fsize=100:100',
        '--',
        '/usr/bin/ffmpeg',
      ]);
    } finally {
      await f.module.close();
    }
  });

  it('should not qualify a partial MP4 after a capped encode fails', async () => {
    const f = await fixture(true, true);
    try {
      await expect(
        f.core.normalize(f.normalization, guard, f.signal),
      ).rejects.toMatchObject({ code: 'EXIT' });
      expect(f.spawn).toHaveBeenCalledTimes(2);
      expect(f.transaction).not.toHaveBeenCalled();
    } finally {
      await f.module.close();
    }
  });

  it('should compose genuine issuance and bind source identity plus both qualified digests', async () => {
    const f = await fixture();
    try {
      const media = await f.core.normalize(f.normalization, guard, f.signal);
      expect(media.source).toBe(f.source);
      expect(f.source.identity.size).toBe(3n);
      for (const [path, evidence] of [
        [media.playbackPath, media.playback],
        [media.thumbnailPath, media.thumbnail],
      ] as const) {
        expect(evidence.sha256).toBe(
          createHash('sha256').update(f.entries.get(path)!.bytes).digest('hex'),
        );
      }
      await expect(
        f.finalizer.finalize({
          claim,
          media,
          source: f.source,
          sourcePermit: f.sourcePermit,
          artifactPermit: f.artifactPermit,
          playback: await f.upload('playback'),
          thumbnail: await f.upload('thumbnail'),
        }),
      ).resolves.toBe('committed');
      expect(f.transaction).toHaveBeenCalledTimes(1);
    } finally {
      await f.module.close();
    }
  });

  it.each([
    ['playback', 'different-bytes'],
    ['thumbnail', 'different-bytes'],
    ['playback', 'same-bytes'],
    ['thumbnail', 'same-bytes'],
    ['playback', 'digest-only'],
    ['thumbnail', 'digest-only'],
  ] as const)(
    'should reject qualified %s %s replacement before uploader identity capture',
    async (role, mode) => {
      const f = await fixture();
      try {
        const media = await f.core.normalize(f.normalization, guard, f.signal);
        const path =
          role === 'playback' ? media.playbackPath : media.thumbnailPath;
        const before = f.entries.get(path)!;
        if (mode === 'digest-only')
          before.bytes = Buffer.alloc(before.bytes.length, 0x42);
        else
          f.put(
            path,
            mode === 'same-bytes'
              ? before.bytes
              : Buffer.alloc(before.bytes.length, 0x42),
          );
        await expect(
          f.finalizer.finalize({
            claim,
            media,
            source: f.source,
            sourcePermit: f.sourcePermit,
            artifactPermit: f.artifactPermit,
            playback: await f.upload('playback'),
            thumbnail: await f.upload('thumbnail'),
          }),
        ).rejects.toThrow();
        expect(f.transaction).not.toHaveBeenCalled();
      } finally {
        await f.module.close();
      }
    },
  );

  it.each(['different-bytes', 'same-bytes', 'digest-only'] as const)(
    'should reject %s source replacement before any processing',
    async (mode) => {
      const f = await fixture();
      try {
        if (mode === 'digest-only')
          f.entries.get(f.source.path)!.bytes = Buffer.from('BBB');
        else
          f.put(
            f.source.path,
            Buffer.from(mode === 'same-bytes' ? 'AAA' : 'BBB'),
          );
        await expect(
          f.core.normalize(f.normalization, guard, f.signal),
        ).rejects.toThrow();
        expect(f.run).not.toHaveBeenCalled();
      } finally {
        await f.module.close();
      }
    },
  );

  it.each(['probe', 'encode'])(
    'should reject source mutation during %s',
    async (phase) => {
      const f = await fixture();
      try {
        const run = f.run.getMockImplementation()!;
        f.run.mockImplementation(async (command) => {
          const result = await run(command);
          if (command.kind === phase) f.put(f.source.path, Buffer.from('BBB'));
          return result;
        });
        await expect(
          f.core.normalize(f.normalization, guard, f.signal),
        ).rejects.toThrow();
        expect(f.transaction).not.toHaveBeenCalled();
      } finally {
        await f.module.close();
      }
    },
  );

  it.each(['decode', 'decode-jpeg'])(
    'should reject output replacement during %s before issuing qualification',
    async (phase) => {
      const f = await fixture();
      try {
        const run = f.run.getMockImplementation()!;
        f.run.mockImplementation(async (command) => {
          const result = await run(command);
          if (command.kind === phase) {
            const path = `${cwd}/${phase === 'decode' ? 'playback.mp4' : 'thumbnail.jpg'}`;
            f.put(path, Buffer.alloc(f.entries.get(path)!.bytes.length, 0x42));
          }
          return result;
        });
        await expect(
          f.core.normalize(f.normalization, guard, f.signal),
        ).rejects.toThrow();
        expect(f.transaction).not.toHaveBeenCalled();
      } finally {
        await f.module.close();
      }
    },
  );

  it('should reject an equivalent separately issued source receipt even under the same permit/execution', async () => {
    const f = await fixture();
    try {
      const media = await f.core.normalize(f.normalization, guard, f.signal);
      // Simulate retirement/recreation by the trusted owner; next O_EXCL create
      // must be a new inode. This does not grant production cleanup authority.
      f.entries.delete(f.source.path);
      const replacement = await f.download();
      expect(replacement.sha256).toBe(f.source.sha256);
      expect(replacement).not.toBe(f.source);
      await expect(
        f.finalizer.finalize({
          claim,
          media,
          source: replacement,
          sourcePermit: f.sourcePermit,
          artifactPermit: f.artifactPermit,
          playback: await f.upload('playback'),
          thumbnail: await f.upload('thumbnail'),
        }),
      ).rejects.toThrow();
      expect(f.transaction).not.toHaveBeenCalled();
    } finally {
      await f.module.close();
    }
  });

  it('should reject copied source receipts and a foreign permit before running media', async () => {
    const f = await fixture();
    try {
      for (const input of [
        { ...f.normalization, source: { ...f.source } },
        {
          ...f.normalization,
          permit: {
            register: (
              request: Parameters<SourceTransferPermit['register']>[0],
            ) => f.sourcePermit.register(request),
          },
        },
      ]) {
        await expect(
          f.core.normalize(input, guard, f.signal),
        ).rejects.toThrow();
      }
      expect(f.run).not.toHaveBeenCalled();
    } finally {
      await f.module.close();
    }
  });
});
