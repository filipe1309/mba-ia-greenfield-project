import { Injectable } from '@nestjs/common';
import {
  StorageService,
  StorageObjectNotFoundException,
  StorageOperationException,
  UploadPartsInvalidException,
  CompletionNotSentException,
} from '../storage/storage.service';
import type { UploadManifestPart } from './entities/upload-session.entity';
import { VideosService } from './videos.service';
import {
  UploadCompletionStoreService,
  type UploadCompletionResult,
} from './upload-completion-store.service';
import {
  InvalidUploadPartsException,
  UploadManifestConflictException,
} from './videos.errors';
import type { UploadSnapshot } from './videos.types';
import { withLeaseHeartbeat } from '../processing/lease-heartbeat';

@Injectable()
export class UploadCompletionService {
  constructor(
    private readonly videos: VideosService,
    private readonly store: UploadCompletionStoreService,
    private readonly storage: StorageService,
  ) {}

  async complete(
    userId: string,
    videoId: string,
    sessionId: string,
    requested: readonly UploadManifestPart[],
  ): Promise<UploadCompletionResult> {
    const snapshot = await this.videos.ownedSession(userId, videoId, sessionId);
    if (
      !Array.isArray(requested) ||
      requested.length < 1 ||
      requested.length > 150 ||
      requested.some(
        (part: unknown, i) =>
          !part ||
          typeof part !== 'object' ||
          !('partNumber' in part) ||
          part.partNumber !== i + 1 ||
          !('etag' in part) ||
          typeof part.etag !== 'string' ||
          part.etag.length < 1 ||
          part.etag.length > 256,
      )
    )
      throw new InvalidUploadPartsException();
    // Do not retain client references across awaits or compare JSON property
    // insertion order. ETags remain opaque, including their quotes.
    const parts = requested.map(({ partNumber, etag }: UploadManifestPart) => ({
      partNumber,
      etag,
    }));
    const claim = await this.store.claim(snapshot, parts);
    if (!claim.token)
      return {
        videoId,
        sessionId,
        status: claim.status,
        videoStatus: claim.videoStatus,
      };
    const token = claim.token;
    try {
      await withLeaseHeartbeat(
        async () => {
          await this.store.heartbeat(snapshot, token);
        },
        async (signal) => {
          const existing = await this.head(snapshot);
          if (existing) {
            // Only a previously frozen intent may reconcile an existing original.
            // A first completion never overwrites/adopts a pre-existing object.
            if (!claim.recovering) throw new StorageOperationException();
            this.verifyHead(snapshot, existing);
            return;
          }
          // HEAD absence/lease expiry is NOT quiescence. Never send another
          // Complete under an uncertain prior remote operation.
          if (claim.recovering || !claim.uploadId)
            throw new StorageOperationException();
          const stored = await this.storage.listParts(
            snapshot.originalKey,
            claim.uploadId,
          );
          if (
            parts.length !== snapshot.partCount ||
            stored.length !== snapshot.partCount ||
            stored.some(
              (part, i) =>
                part.partNumber !== i + 1 ||
                part.etag !== parts[i].etag ||
                part.size !==
                  (i === snapshot.partCount - 1
                    ? Number(snapshot.expectedSize) - i * snapshot.partSize
                    : snapshot.partSize),
            )
          )
            throw new UploadManifestConflictException();
          await this.store.freeze(snapshot, token, parts);
          signal.throwIfAborted();
          let ack: { etag: string };
          try {
            // Adapter revalidates all pages immediately before Complete.
            ack = await this.storage.completeMultipart(
              snapshot.originalKey,
              claim.uploadId,
              Number(snapshot.expectedSize),
              parts,
              signal,
            );
          } catch (error) {
            if (error instanceof CompletionNotSentException) {
              await this.store.unfreezeNotSent(snapshot, token, parts);
              if (error.manifestConflict)
                throw new UploadManifestConflictException();
              throw new StorageOperationException();
            }
            if (error instanceof UploadPartsInvalidException)
              throw new UploadManifestConflictException();
            // Ambiguous calls require independently verified HEAD, never expiry.
            const recovered = await this.head(snapshot);
            if (!recovered) throw new StorageOperationException();
            this.verifyHead(snapshot, recovered);
            return;
          }
          const confirmed = await this.head(snapshot);
          if (!confirmed) throw new StorageOperationException();
          this.verifyHead(snapshot, confirmed);
          if (ack.etag !== confirmed.etag)
            throw new StorageOperationException();
        },
      );
      // Join all renewals before committing terminal session state. A renewal
      // failure cannot race finish and accidentally turn into success.
      return await this.store.finish(snapshot, token);
    } catch (error) {
      await this.store.defer(snapshot, token);
      throw error;
    }
  }

  private async head(
    snapshot: UploadSnapshot,
  ): Promise<Awaited<ReturnType<StorageService['headObject']>> | null> {
    try {
      return await this.storage.headObject(snapshot.originalKey);
    } catch (error) {
      if (error instanceof StorageObjectNotFoundException) return null;
      throw error;
    }
  }

  private verifyHead(
    snapshot: UploadSnapshot,
    head: Awaited<ReturnType<StorageService['headObject']>>,
  ): void {
    if (
      head.key !== snapshot.originalKey ||
      head.size !== Number(snapshot.expectedSize) ||
      !head.etag ||
      head.metadata['video-id'] !== snapshot.videoId ||
      head.metadata['session-id'] !== snapshot.sessionId ||
      head.metadata.generation !== String(snapshot.generation) ||
      head.metadata['declared-size'] !== snapshot.expectedSize
    )
      throw new StorageOperationException();
  }
}
