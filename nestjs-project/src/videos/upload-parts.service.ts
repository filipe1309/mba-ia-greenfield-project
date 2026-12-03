import { Inject, Injectable } from '@nestjs/common';
import { ResourceAdmissionService } from '../processing/resource-admission.service';
import {
  StorageService,
  StorageOperationException,
} from '../storage/storage.service';
import {
  UPLOAD_CREATION_OPTIONS,
  type UploadCreationOptions,
} from './videos.constants';
import { UploadCreationService } from './upload-creation.service';
import { UploadControlStoreService } from './upload-control-store.service';
import { VideosService } from './videos.service';
import {
  InvalidUploadPartsException,
  UploadStateConflictException,
} from './videos.errors';
import type { SignUploadPartDto } from './dto/sign-upload-parts.dto';
import type { UploadSnapshot } from './videos.types';

export interface SignedPartsResult {
  parts: {
    partNumber: number;
    url: string;
    expiresAt: string;
    headers: { 'Content-MD5': string };
  }[];
}
export interface ListedPartsResult {
  parts: { partNumber: number; etag: string; size: string }[];
}

@Injectable()
export class UploadPartsService {
  constructor(
    private readonly videos: VideosService,
    private readonly creation: UploadCreationService,
    private readonly store: UploadControlStoreService,
    private readonly admission: ResourceAdmissionService,
    private readonly storage: StorageService,
    @Inject(UPLOAD_CREATION_OPTIONS)
    private readonly options: UploadCreationOptions,
  ) {}

  async sign(
    userId: string,
    videoId: string,
    sessionId: string,
    requested: readonly SignUploadPartDto[],
  ): Promise<SignedPartsResult> {
    let snapshot = await this.videos.ownedSession(userId, videoId, sessionId);
    this.validate(snapshot, requested);
    if (snapshot.status === 'initiating') {
      await this.creation.resume(userId, videoId, sessionId);
      snapshot = await this.videos.ownedSession(userId, videoId, sessionId);
    }
    this.uploading(snapshot);
    const claim = await this.store.claim(snapshot);
    if (!claim?.uploadId) throw new UploadStateConflictException();
    try {
      const reservation = await this.admission.resumeUpload(
        this.options.storageTarget,
        snapshot,
      );
      // SDK signs at second precision. Persist the conservative upper bound
      // before generating any capability; no URL is returned after a lost CAS.
      const upperExpiry = new Date(Date.now() + 900000);
      await this.admission.markExternalWriter(reservation, upperExpiry);
      const parts: SignedPartsResult['parts'] = [];
      for (const part of requested) {
        if (Date.now() + 900000 > upperExpiry.getTime() + 999)
          throw new StorageOperationException();
        const url = await this.storage.signPart(
          snapshot.originalKey,
          claim.uploadId,
          part.partNumber,
          part.contentMD5,
          Number(snapshot.expectedSize),
        );
        const query = new URL(url).searchParams;
        const stamp = query.get('X-Amz-Date');
        if (!stamp || !/^\d{8}T\d{6}Z$/.test(stamp))
          throw new StorageOperationException();
        const issued = Date.UTC(
          +stamp.slice(0, 4),
          +stamp.slice(4, 6) - 1,
          +stamp.slice(6, 8),
          +stamp.slice(9, 11),
          +stamp.slice(11, 13),
          +stamp.slice(13, 15),
        );
        const expiresAt = new Date(issued + 900000);
        if (expiresAt > upperExpiry) throw new StorageOperationException();
        parts.push({
          partNumber: part.partNumber,
          url,
          expiresAt: expiresAt.toISOString(),
          headers: { 'Content-MD5': part.contentMD5 },
        });
      }
      await this.store.finish(snapshot, claim.token);
      return { parts };
    } catch (error) {
      await this.store.defer(snapshot, claim.token);
      throw error;
    }
  }

  async list(
    userId: string,
    videoId: string,
    sessionId: string,
  ): Promise<ListedPartsResult> {
    const snapshot = await this.videos.ownedSession(userId, videoId, sessionId);
    this.uploading(snapshot);
    const claim = await this.store.claim(snapshot);
    if (!claim?.uploadId) throw new UploadStateConflictException();
    try {
      const parts = await this.storage.listParts(
        snapshot.originalKey,
        claim.uploadId,
      );
      if (
        parts.length > snapshot.partCount ||
        parts.some(
          (part, i) =>
            part.partNumber < 1 ||
            part.partNumber > snapshot.partCount ||
            (i > 0 && parts[i - 1].partNumber >= part.partNumber),
        )
      )
        throw new StorageOperationException();
      await this.store.finish(snapshot, claim.token);
      return {
        parts: parts.map((part) => ({
          partNumber: part.partNumber,
          etag: part.etag,
          size: String(part.size),
        })),
      };
    } catch (error) {
      await this.store.defer(snapshot, claim.token);
      throw error;
    }
  }

  private uploading(snapshot: UploadSnapshot): void {
    if (
      snapshot.status !== 'uploading' ||
      snapshot.videoStatus !== 'draft' ||
      snapshot.expiresAt.getTime() <= Date.now()
    )
      throw new UploadStateConflictException();
  }
  private validate(
    snapshot: UploadSnapshot,
    parts: readonly SignUploadPartDto[],
  ): void {
    if (
      snapshot.videoStatus !== 'draft' ||
      snapshot.expiresAt.getTime() <= Date.now() ||
      !['initiating', 'uploading'].includes(snapshot.status)
    )
      throw new UploadStateConflictException();
    if (
      parts.length < 1 ||
      parts.length > 12 ||
      new Set(parts.map((part) => part.partNumber)).size !== parts.length ||
      parts.some(
        (part) =>
          !Number.isInteger(part.partNumber) ||
          part.partNumber < 1 ||
          part.partNumber > snapshot.partCount ||
          typeof part.contentMD5 !== 'string' ||
          !/^[A-Za-z0-9+/]{22}==$/.test(part.contentMD5) ||
          Buffer.from(part.contentMD5, 'base64').toString('base64') !==
            part.contentMD5,
      )
    )
      throw new InvalidUploadPartsException();
  }
}
