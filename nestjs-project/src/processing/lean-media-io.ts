import { Inject, Injectable } from '@nestjs/common';
import {
  S3Client,
  GetObjectCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
  HeadObjectCommand,
  HeadBucketCommand,
  CreateBucketCommand,
} from '@aws-sdk/client-s3';
import type { ConfigType } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { constants, createWriteStream } from 'node:fs';
import {
  access,
  mkdtemp,
  open,
  realpath,
  rm,
  stat,
  statfs,
} from 'node:fs/promises';
import { join } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { finished, pipeline } from 'node:stream/promises';
import storageConfig from '../config/storage.config';
import { PHASE03_DEFAULTS as defaults } from '../config/phase03.constants';
import { STORAGE_INTERNAL_CLIENT } from '../storage/storage.constants';
import { StorageService } from '../storage/storage.service';
import type { ProcessingPayload } from '../videos/entities/processing-outbox.entity';
import { resourceBudget, type LeanWorkspace } from './lean-media-tools';

@Injectable()
export class LeanMediaIo {
  constructor(
    private readonly storage: StorageService,
    @Inject(STORAGE_INTERNAL_CLIENT) private readonly client: S3Client,
    @Inject(storageConfig.KEY)
    private readonly config: ConfigType<typeof storageConfig>,
  ) {}

  async prepareStorage(): Promise<void> {
    try {
      await this.client.send(
        new HeadBucketCommand({ Bucket: this.config.bucket }),
        { abortSignal: AbortSignal.timeout(10_000) },
      );
    } catch (error) {
      // Only a positively absent bucket may be created. Never rewrite a
      // preexisting policy, grant anonymous access or delete stored data.
      if (
        !(error instanceof Error) ||
        !('name' in error) ||
        !['NotFound', 'NoSuchBucket'].includes(error.name)
      )
        throw error;
      try {
        await this.client.send(
          new CreateBucketCommand({ Bucket: this.config.bucket }),
          { abortSignal: AbortSignal.timeout(10_000) },
        );
      } catch (creationError) {
        if (
          !(creationError instanceof Error) ||
          creationError.name !== 'BucketAlreadyOwnedByYou'
        )
          throw creationError;
      }
    }
  }

  private paths(): { scratch: string; storage: string } {
    const scratch = process.env.VIDEO_SCRATCH_DIR ?? '/scratch';
    const storage =
      process.env.VIDEO_STORAGE_CAPACITY_PATH ?? '/admission/storage';
    if (
      !scratch.startsWith('/') ||
      scratch === '/' ||
      !storage.startsWith('/') ||
      storage === '/'
    )
      throw new Error('Explicit media paths required');
    return { scratch, storage };
  }

  async admit(payload: ProcessingPayload): Promise<LeanWorkspace> {
    const head = await this.storage.headObject(payload.originalKey);
    if (
      !Number.isSafeInteger(head.size) ||
      head.size <= 0 ||
      head.size > defaults.maxUploadBytes ||
      head.metadata['video-id'] !== payload.videoId ||
      head.metadata.generation !== String(payload.generation) ||
      head.metadata['declared-size'] !== String(head.size) ||
      !head.metadata['session-id']
    )
      throw new Error('Invalid original identity');
    const paths = this.paths();
    for (const path of Object.values(paths)) {
      if ((await realpath(path)) !== path || !(await stat(path)).isDirectory())
        throw new Error('Invalid media directory');
    }
    await access(
      paths.scratch,
      constants.R_OK | constants.W_OK | constants.X_OK,
    );
    const local = await statfs(paths.scratch, { bigint: true });
    const remote = await statfs(paths.storage, { bigint: true });
    // Both paths must fit the conservative combined projection, including
    // aliases: never grant the same filesystem's free bytes to both writers.
    const outputBytes = resourceBudget(
      local.bavail * local.bsize,
      remote.bavail * remote.bsize,
      BigInt(head.size),
    );
    const cwd = await mkdtemp(join(paths.scratch, 'video-'));
    return {
      cwd,
      inputBytes: head.size,
      etag: head.etag,
      sessionId: head.metadata['session-id'],
      outputBytes,
    };
  }

  async check(signal: AbortSignal): Promise<void> {
    signal.throwIfAborted();
    for (const path of Object.values(this.paths())) {
      const fs = await statfs(path, { bigint: true });
      if (fs.bavail * fs.bsize < 1_073_741_824n)
        throw new Error('Media disk pressure');
      signal.throwIfAborted();
    }
  }

  async download(
    payload: ProcessingPayload,
    workspace: LeanWorkspace,
    signal: AbortSignal,
  ): Promise<string> {
    signal.throwIfAborted();
    const transferSignal = AbortSignal.any([
      signal,
      AbortSignal.timeout(86_400_000),
    ]);
    const result = await this.client.send(
      new GetObjectCommand({
        Bucket: this.config.bucket,
        Key: payload.originalKey,
        IfMatch: workspace.etag,
      }),
      { abortSignal: transferSignal },
    );
    if (!(result.Body instanceof Readable))
      throw new Error('Missing media stream');
    const body = result.Body;
    try {
      if (
        result.ContentLength !== workspace.inputBytes ||
        result.ETag !== workspace.etag ||
        result.Metadata?.['video-id'] !== payload.videoId ||
        result.Metadata?.generation !== String(payload.generation) ||
        result.Metadata?.['session-id'] !== workspace.sessionId ||
        result.Metadata?.['declared-size'] !== String(workspace.inputBytes)
      ) {
        throw new Error('Original identity changed');
      }
      let bytes = 0;
      const hash = createHash('sha256');
      const check = (checkSignal: AbortSignal) => this.check(checkSignal);
      let nextCheck = defaults.partSizeBytes;
      const limit = new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          // Backpressure keeps disk checks serial and no media-sized buffer.
          void (async () => {
            try {
              signal.throwIfAborted();
              bytes += chunk.length;
              if (bytes > workspace.inputBytes)
                throw new Error('Media input limit exceeded');
              if (bytes >= nextCheck) {
                await check(signal);
                nextCheck = bytes + defaults.partSizeBytes;
              }
              hash.update(chunk);
              callback(null, chunk);
            } catch {
              callback(new Error('Media input transfer failed'));
            }
          })();
        },
      });
      // Input byte cap plus admission protects the normal case; ENOSPC and
      // concurrent shared writers remain retryable, never a quota guarantee.
      await check(signal);
      await pipeline(
        body,
        limit,
        createWriteStream(join(workspace.cwd, 'input.media'), {
          flags: 'wx',
          mode: 0o600,
        }),
        { signal: transferSignal },
      );
      if (bytes !== workspace.inputBytes) throw new Error('Truncated original');
      return hash.digest('hex');
    } finally {
      body.destroy();
      // Join the stream's actual close, not just the SDK response headers.
      await Promise.allSettled([finished(body, { cleanup: true })]);
    }
  }

  async upload(
    cwd: string,
    name: 'playback.mp4' | 'thumbnail-fallback.jpg',
    key: string,
    expectedBytes: number,
    signal: AbortSignal,
  ): Promise<{ size: number }> {
    const requestSignal = () =>
      AbortSignal.any([signal, AbortSignal.timeout(60_000)]);
    const handle = await open(join(cwd, name), 'r');
    let uploadId: string | undefined;
    let completing = false;
    try {
      const info = await handle.stat();
      if (
        !info.isFile() ||
        info.size !== expectedBytes ||
        expectedBytes <= 0 ||
        !Number.isSafeInteger(expectedBytes)
      )
        throw new Error('Invalid media artifact');
      const type = name === 'playback.mp4' ? 'video/mp4' : 'image/jpeg';
      const created = await this.client.send(
        new CreateMultipartUploadCommand({
          Bucket: this.config.bucket,
          Key: key,
          ContentType: type,
        }),
        { abortSignal: requestSignal() },
      );
      uploadId = created.UploadId;
      if (!uploadId) throw new Error('Missing artifact upload');
      const parts: { PartNumber: number; ETag: string }[] = [];
      const buffer = Buffer.alloc(
        Math.min(defaults.partSizeBytes, expectedBytes),
      );
      for (let offset = 0; offset < expectedBytes; ) {
        await this.check(signal);
        const size = Math.min(buffer.length, expectedBytes - offset);
        let read = 0;
        while (read < size) {
          const outcome = await handle.read(
            buffer,
            read,
            size - read,
            offset + read,
          );
          if (!outcome.bytesRead) throw new Error('Truncated artifact');
          read += outcome.bytesRead;
        }
        const body = buffer.subarray(0, size);
        const part = await this.client.send(
          new UploadPartCommand({
            Bucket: this.config.bucket,
            Key: key,
            UploadId: uploadId,
            PartNumber: parts.length + 1,
            Body: body,
            ContentLength: size,
            ContentMD5: createHash('md5').update(body).digest('base64'),
          }),
          { abortSignal: requestSignal() },
        );
        if (!part.ETag) throw new Error('Missing part acknowledgment');
        parts.push({ PartNumber: parts.length + 1, ETag: part.ETag });
        offset += size;
      }
      signal.throwIfAborted();
      completing = true;
      await this.client.send(
        new CompleteMultipartUploadCommand({
          Bucket: this.config.bucket,
          Key: key,
          UploadId: uploadId,
          MultipartUpload: { Parts: parts },
          IfNoneMatch: '*',
        }),
        { abortSignal: requestSignal() },
      );
      const head = await this.client.send(
        new HeadObjectCommand({ Bucket: this.config.bucket, Key: key }),
        { abortSignal: requestSignal() },
      );
      if (
        head.ContentLength !== expectedBytes ||
        head.ContentType !== type ||
        !head.ETag
      )
        throw new Error('Invalid uploaded artifact');
      return { size: expectedBytes };
    } catch (error) {
      // Once Complete may have been sent, retain the unique attempt's object.
      // Never delete originals, winners, or infer remote absence from timeout.
      if (uploadId && !completing) {
        try {
          await this.client.send(
            new AbortMultipartUploadCommand({
              Bucket: this.config.bucket,
              Key: key,
              UploadId: uploadId,
            }),
            { abortSignal: AbortSignal.timeout(10_000) },
          );
        } catch {
          throw new Error('Artifact upload and abort failed');
        }
      }
      throw error;
    } finally {
      await handle.close();
    }
  }

  async remove(workspace: LeanWorkspace): Promise<void> {
    // Only the mkdtemp path created by this processor; never a supplied key.
    if (!workspace.cwd.startsWith(join(this.paths().scratch, 'video-')))
      throw new Error('Invalid media workspace');
    await rm(workspace.cwd, { recursive: true, force: false });
  }
}
