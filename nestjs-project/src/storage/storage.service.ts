import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListMultipartUploadsCommand,
  ListPartsCommand,
  UploadPartCommand,
  type S3Client,
} from '@aws-sdk/client-s3';
import type { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { DomainException } from '../common/exceptions/domain.exception';
import { PHASE03_DEFAULTS } from '../config/phase03.constants';
import storageConfig from '../config/storage.config';
import {
  STORAGE_INTERNAL_CLIENT,
  STORAGE_PUBLIC_CLIENT,
  STORAGE_PRESIGN,
} from './storage.constants';

export interface StoredPart {
  partNumber: number;
  size: number;
  etag: string;
}
export interface UploadManifestPart {
  partNumber: number;
  etag: string;
}

export interface ReadResponseOptions {
  contentType?: string;
  filename?: string;
}

export class StorageOperationException extends DomainException {
  constructor() {
    super(
      'STORAGE_UNAVAILABLE',
      503,
      'Storage operation is temporarily unavailable',
    );
  }
}
export class StorageObjectNotFoundException extends DomainException {
  constructor() {
    super('STORAGE_OBJECT_NOT_FOUND', 404, 'Storage object was not found');
  }
}
export class StorageUploadNotFoundException extends DomainException {
  constructor() {
    super('STORAGE_UPLOAD_NOT_FOUND', 409, 'Multipart upload was not found');
  }
}
export class UploadPartsInvalidException extends DomainException {
  constructor() {
    super(
      'UPLOAD_PARTS_INVALID',
      409,
      'Multipart geometry or manifest is invalid',
    );
  }
}

// Only thrown by the adapter BEFORE calling send(Complete...). It must never
// wrap SDK send failures: those may have reached remote storage.
export class CompletionNotSentException extends DomainException {
  constructor(readonly manifestConflict: boolean) {
    super(
      manifestConflict ? 'UPLOAD_PARTS_INVALID' : 'STORAGE_UNAVAILABLE',
      manifestConflict ? 409 : 503,
      manifestConflict
        ? 'Multipart geometry or manifest is invalid'
        : 'Storage operation is temporarily unavailable',
    );
  }
}

// Control plane only. Callers own authorization, admission and writer fencing;
// this opt-in module never creates sessions, receives bodies or releases claims.
@Injectable()
export class StorageService implements OnModuleDestroy {
  constructor(
    @Inject(storageConfig.KEY)
    private readonly config: ConfigType<typeof storageConfig>,
    @Inject(STORAGE_INTERNAL_CLIENT) private readonly internal: S3Client,
    @Inject(STORAGE_PUBLIC_CLIENT) private readonly publicClient: S3Client,
    @Inject(STORAGE_PRESIGN) private readonly presign: typeof getSignedUrl,
  ) {}
  async createMultipart(
    key: string,
    metadata: Record<string, string>,
  ): Promise<string> {
    try {
      const result = await this.internal.send(
        new CreateMultipartUploadCommand({
          Bucket: this.config.bucket,
          Key: key,
          Metadata: metadata,
        }),
        { abortSignal: AbortSignal.timeout(10000) },
      );
      if (!result.UploadId) throw new StorageOperationException();
      return result.UploadId;
    } catch {
      throw new StorageOperationException();
    }
  }

  // Required for a lost create response. Prefix is only a server-side filter;
  // exact identity is checked on EVERY page. Empty list is not quiescence proof.
  async listMultipartForKey(key: string, pageSize = 1000): Promise<string[]> {
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 1000)
      throw new StorageOperationException();
    const uploads = new Set<string>();
    const markers = new Set<string>();
    const signal = AbortSignal.timeout(10000);
    let keyMarker: string | undefined;
    let uploadMarker: string | undefined;
    try {
      do {
        const result = await this.internal.send(
          new ListMultipartUploadsCommand({
            Bucket: this.config.bucket,
            Prefix: key,
            MaxUploads: pageSize,
            KeyMarker: keyMarker,
            UploadIdMarker: uploadMarker,
          }),
          { abortSignal: signal },
        );
        for (const upload of result.Uploads ?? []) {
          if (!upload.Key || !upload.UploadId)
            throw new StorageOperationException();
          if (upload.Key === key) uploads.add(upload.UploadId);
        }
        if (!result.IsTruncated) break;
        keyMarker = result.NextKeyMarker;
        uploadMarker = result.NextUploadIdMarker;
        // The pinned MinIO exact-key implementation emits only the next upload
        // marker. Infer its key ONLY from a nonempty page entirely for this key;
        // never infer an ID, accept a prefix sibling or restart enumeration.
        if (
          !keyMarker &&
          uploadMarker &&
          result.Uploads?.length &&
          result.Uploads.every((upload) => upload.Key === key) &&
          result.Uploads.at(-1)?.UploadId === uploadMarker
        )
          keyMarker = key;
        if (!keyMarker || !uploadMarker) throw new StorageOperationException();
        const marker = JSON.stringify([keyMarker, uploadMarker]);
        if (markers.has(marker)) throw new StorageOperationException();
        markers.add(marker);
      } while (!signal.aborted);
      if (signal.aborted) throw new StorageOperationException();
      return [...uploads];
    } catch {
      throw new StorageOperationException();
    }
  }

  async signPart(
    key: string,
    uploadId: string,
    part: number,
    md5: string,
    size: number,
  ): Promise<string> {
    const count = this.partCount(size);
    if (
      !Number.isInteger(part) ||
      part < 1 ||
      part > count ||
      !/^[A-Za-z0-9+/]{22}==$/.test(md5) ||
      Buffer.from(md5, 'base64').toString('base64') !== md5
    ) {
      throw new UploadPartsInvalidException();
    }
    try {
      return await this.presign(
        this.publicClient,
        new UploadPartCommand({
          Bucket: this.config.bucket,
          Key: key,
          UploadId: uploadId,
          PartNumber: part,
          ContentMD5: md5,
        }),
        {
          expiresIn: PHASE03_DEFAULTS.putUrlTtlSeconds,
          signableHeaders: new Set(['content-md5']),
        },
      );
    } catch {
      throw new StorageOperationException();
    }
  }

  async listParts(
    key: string,
    uploadId: string,
    pageSize = 1000,
  ): Promise<StoredPart[]> {
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 1000)
      throw new UploadPartsInvalidException();
    const parts: StoredPart[] = [];
    let marker: string | undefined;
    const signal = AbortSignal.timeout(10000);
    try {
      do {
        const result = await this.internal.send(
          new ListPartsCommand({
            Bucket: this.config.bucket,
            Key: key,
            UploadId: uploadId,
            MaxParts: pageSize,
            ...(marker === undefined ? {} : { PartNumberMarker: marker }),
          }),
          { abortSignal: signal },
        );
        for (const part of result.Parts ?? []) {
          if (
            !Number.isInteger(part.PartNumber) ||
            part.PartNumber! < 1 ||
            !Number.isSafeInteger(part.Size) ||
            part.Size! < 0 ||
            !part.ETag
          )
            throw new StorageOperationException();
          parts.push({
            partNumber: part.PartNumber!,
            size: part.Size!,
            etag: part.ETag,
          });
        }
        if (!result.IsTruncated) break;
        const next = result.NextPartNumberMarker;
        if (
          !next ||
          !/^\d+$/.test(next) ||
          Number(next) <= Number(marker ?? '0') ||
          Number(next) > 10000
        ) {
          throw new StorageOperationException();
        }
        marker = next;
      } while (marker !== undefined);
      return parts;
    } catch (error) {
      if (this.errorName(error) === 'NoSuchUpload')
        throw new StorageUploadNotFoundException();
      throw new StorageOperationException();
    }
  }

  async completeMultipart(
    key: string,
    uploadId: string,
    size: number,
    parts: readonly UploadManifestPart[],
    leaseSignal?: AbortSignal,
  ): Promise<{ etag: string }> {
    let frozen: UploadManifestPart[];
    try {
      const count = this.partCount(size);
      // Snapshot before awaiting I/O; callers cannot mutate the transmitted manifest.
      frozen = parts.map((part) => ({
        partNumber: part.partNumber,
        etag: part.etag,
      }));
      if (
        frozen.length !== count ||
        frozen.some(
          (part, index) => part.partNumber !== index + 1 || !part.etag,
        )
      )
        throw new UploadPartsInvalidException();
      const stored = await this.listParts(key, uploadId);
      if (
        stored.length !== count ||
        stored.some(
          (part, index) =>
            part.partNumber !== index + 1 ||
            part.etag !== frozen[index].etag ||
            part.size !==
              (index === count - 1
                ? size - index * PHASE03_DEFAULTS.partSizeBytes
                : PHASE03_DEFAULTS.partSizeBytes),
        )
      ) {
        throw new UploadPartsInvalidException();
      }
      leaseSignal?.throwIfAborted();
    } catch (error) {
      throw new CompletionNotSentException(
        error instanceof UploadPartsInvalidException,
      );
    }
    try {
      const result = await this.internal.send(
        new CompleteMultipartUploadCommand({
          Bucket: this.config.bucket,
          Key: key,
          UploadId: uploadId,
          MultipartUpload: {
            Parts: frozen.map((part) => ({
              PartNumber: part.partNumber,
              ETag: part.etag,
            })),
          },
        }),
        {
          abortSignal: leaseSignal
            ? AbortSignal.any([leaseSignal, AbortSignal.timeout(10000)])
            : AbortSignal.timeout(10000),
        },
      );
      // SDK deserializer rejects embedded HTTP200 errors. Missing ACK identity
      // also remains ambiguous; never turn a timeout/NoSuchUpload into success.
      if (
        !result.ETag ||
        result.Key !== key ||
        result.Bucket !== this.config.bucket
      )
        throw new StorageOperationException();
      return { etag: result.ETag };
    } catch {
      throw new StorageOperationException();
    }
  }

  async headObject(key: string): Promise<{
    key: string;
    size: number;
    etag: string;
    metadata: Record<string, string>;
  }> {
    try {
      const result = await this.internal.send(
        new HeadObjectCommand({ Bucket: this.config.bucket, Key: key }),
        { abortSignal: AbortSignal.timeout(10000) },
      );
      if (
        !Number.isSafeInteger(result.ContentLength) ||
        result.ContentLength! < 0 ||
        !result.ETag
      )
        throw new StorageOperationException();
      return {
        key,
        size: result.ContentLength!,
        etag: result.ETag,
        metadata: result.Metadata ?? {},
      };
    } catch (error) {
      if (
        this.errorName(error) === 'NotFound' ||
        this.errorName(error) === 'NoSuchKey'
      )
        throw new StorageObjectNotFoundException();
      throw new StorageOperationException();
    }
  }

  async abortMultipart(key: string, uploadId: string): Promise<void> {
    try {
      await this.internal.send(
        new AbortMultipartUploadCommand({
          Bucket: this.config.bucket,
          Key: key,
          UploadId: uploadId,
        }),
        { abortSignal: AbortSignal.timeout(10000) },
      );
    } catch (error) {
      // An idempotent absent upload is a result, NOT proof all in-flight PUTs
      // stopped. The caller must drain, list/reconcile and retain reservations.
      if (this.errorName(error) !== 'NoSuchUpload')
        throw new StorageOperationException();
    }
  }

  async signGet(
    key: string,
    disposition: 'inline' | 'attachment' = 'inline',
    options: ReadResponseOptions = {},
  ): Promise<string> {
    try {
      return await this.presign(
        this.publicClient,
        new GetObjectCommand({
          Bucket: this.config.bucket,
          Key: key,
          ResponseContentDisposition: this.readDisposition(
            disposition,
            options.filename,
          ),
          ...(options.contentType && {
            ResponseContentType: options.contentType,
          }),
        }),
        { expiresIn: PHASE03_DEFAULTS.resolverTtlSeconds },
      );
    } catch {
      throw new StorageOperationException();
    }
  }

  async signHead(
    key: string,
    options: ReadResponseOptions & {
      disposition?: 'inline' | 'attachment';
    } = {},
  ): Promise<string> {
    try {
      return await this.presign(
        this.publicClient,
        new HeadObjectCommand({
          Bucket: this.config.bucket,
          Key: key,
          ...(options.disposition && {
            ResponseContentDisposition: this.readDisposition(
              options.disposition,
              options.filename,
            ),
          }),
          ...(options.contentType && {
            ResponseContentType: options.contentType,
          }),
        }),
        { expiresIn: PHASE03_DEFAULTS.resolverTtlSeconds },
      );
    } catch {
      throw new StorageOperationException();
    }
  }

  onModuleDestroy(): void {
    this.internal.destroy();
    this.publicClient.destroy();
  }

  private readDisposition(
    disposition: 'inline' | 'attachment',
    filename?: string,
  ): string {
    if (filename === undefined) return disposition;
    // Defense at the signing boundary: Unicode is carried only by RFC5987,
    // with an ASCII quoted fallback. Never accept path/header/control syntax.
    const safe =
      Array.from(filename.normalize('NFC'))
        .map((character) =>
          /[\p{Cc}\p{Cf}\p{Cs}/\\"]/u.test(character) ? '_' : character,
        )
        .slice(0, 200)
        .join('') || 'video';
    const fallback = safe.replace(/[^\u0020-\u007e]/g, '_');
    const encoded = encodeURIComponent(safe).replace(
      /['()*]/g,
      (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
    );
    return `${disposition}; filename="${fallback}"; filename*=UTF-8''${encoded}`;
  }

  private partCount(size: number): number {
    if (
      !Number.isSafeInteger(size) ||
      size < 1 ||
      size > PHASE03_DEFAULTS.maxUploadBytes
    )
      throw new UploadPartsInvalidException();
    return Math.ceil(size / PHASE03_DEFAULTS.partSizeBytes);
  }

  private errorName(error: unknown): string | undefined {
    return error instanceof Error ? error.name : undefined;
  }
}
