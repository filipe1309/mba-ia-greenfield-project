import { Injectable } from '@nestjs/common';
import {
  StorageService,
  StorageOperationException,
  StorageUploadNotFoundException,
} from '../storage/storage.service';
import { VideosService } from './videos.service';
import { UploadControlStoreService } from './upload-control-store.service';

@Injectable()
export class UploadAbortService {
  constructor(
    private readonly videos: VideosService,
    private readonly store: UploadControlStoreService,
    private readonly storage: StorageService,
  ) {}

  async abort(
    userId: string,
    videoId: string,
    sessionId: string,
  ): Promise<void> {
    const snapshot = await this.videos.ownedSession(userId, videoId, sessionId);
    const claim = await this.store.claim(snapshot, true);
    if (!claim) return;
    try {
      const uploads = await this.storage.listMultipartForKey(
        snapshot.originalKey,
      );
      for (const id of new Set([
        ...uploads,
        ...(claim.uploadId ? [claim.uploadId] : []),
      ])) {
        await this.storage.abortMultipart(snapshot.originalKey, id);
        try {
          await this.storage.listParts(snapshot.originalKey, id);
          throw new StorageOperationException();
        } catch (error) {
          if (!(error instanceof StorageUploadNotFoundException)) throw error;
        }
      }
      if (
        (await this.storage.listMultipartForKey(snapshot.originalKey)).length ||
        claim.signed ||
        claim.uncertainInitiation
      )
        throw new StorageOperationException();
      // No URLs were ever emitted and no initiating request remains uncertain.
      // No release: a remote storage quiescence adapter is not yet available.
      await this.store.finish(snapshot, claim.token, true);
    } catch (error) {
      await this.store.defer(snapshot, claim.token);
      throw error;
    }
  }
}
