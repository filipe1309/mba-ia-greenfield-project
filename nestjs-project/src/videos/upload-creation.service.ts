import { Inject, Injectable, Logger } from '@nestjs/common';
import { ChannelsService } from '../channels/channels.service';
import { ResourceAdmissionService } from '../processing/resource-admission.service';
import {
  StorageService,
  StorageOperationException,
} from '../storage/storage.service';
import { UploadCreationStoreService } from './upload-creation-store.service';
import { VideosService } from './videos.service';
import {
  UPLOAD_CREATION_OPTIONS,
  VIDEO_CREATION,
  type UploadCreationOptions,
} from './videos.constants';
import {
  ChannelNotAvailableException,
  InvalidUploadSizeException,
  InvalidVideoTitleException,
  UploadStateConflictException,
} from './videos.errors';
import type {
  UploadCreationInput,
  UploadCreationResult,
  UploadSnapshot,
} from './videos.types';
@Injectable()
export class UploadCreationService {
  private readonly logger = new Logger(UploadCreationService.name);
  constructor(
    private readonly store: UploadCreationStoreService,
    private readonly videos: VideosService,
    private readonly channels: ChannelsService,
    private readonly admission: ResourceAdmissionService,
    private readonly storage: StorageService,
    @Inject(UPLOAD_CREATION_OPTIONS)
    private readonly options: UploadCreationOptions,
  ) {}

  async create(
    userId: string,
    input: UploadCreationInput,
  ): Promise<UploadCreationResult> {
    if (
      typeof input.size !== 'string' ||
      !/^[1-9]\d{0,10}$/.test(input.size) ||
      BigInt(input.size) > 10000000000n
    )
      throw new InvalidUploadSizeException();
    if (typeof input.title !== 'string') throw new InvalidVideoTitleException();
    const title = input.title.trim();
    if (title.length === 0 || [...title].length > 255)
      throw new InvalidVideoTitleException();
    const channel = await this.channels.findByUserId(userId);
    if (!channel) throw new ChannelNotAvailableException();
    const snapshot = await this.store.createDraft(
      channel.id,
      input.size,
      title,
    );
    try {
      await this.initialize(snapshot);
    } catch {
      // Approved domain outcome: the resource ALREADY exists. Return its truthful
      // state, never disguise a durable draft as a failed precommit creation.
      this.logger.warn(
        `Initiation deferred video=${snapshot.videoId} session=${snapshot.sessionId}`,
      );
    }
    try {
      return await this.videos.creationResult(
        userId,
        snapshot.videoId,
        snapshot.sessionId,
      );
    } catch {
      // The initial commit is known successful, even if DB is unavailable now.
      // Conservative initiating does not promise readiness or undo the resource.
      this.logger.warn(
        `Creation observation deferred video=${snapshot.videoId} session=${snapshot.sessionId}`,
      );
      return {
        videoId: snapshot.videoId,
        sessionId: snapshot.sessionId,
        status: 'initiating',
        videoStatus: 'draft',
        partSize: snapshot.partSize,
        partCount: snapshot.partCount,
        expiresAt: snapshot.expiresAt.toISOString(),
        location: `/videos/${snapshot.videoId}`,
      };
    }
  }

  async resume(
    userId: string,
    videoId: string,
    sessionId: string,
  ): Promise<UploadCreationResult> {
    const snapshot = await this.videos.ownedSession(userId, videoId, sessionId);
    if (
      snapshot.expiresAt.getTime() <= Date.now() ||
      snapshot.videoStatus !== 'draft'
    )
      throw new UploadStateConflictException();
    if (snapshot.status === 'initiating') await this.initialize(snapshot);
    else if (snapshot.status === 'uploading')
      await this.reconcileDuplicates(snapshot);
    else throw new UploadStateConflictException();
    return await this.videos.creationResult(userId, videoId, sessionId);
  }

  private async reconcileDuplicates(snapshot: UploadSnapshot): Promise<void> {
    const winner = await this.store.currentUpload(snapshot);
    if (!winner) throw new UploadStateConflictException();
    // The retained unresolved reservation plus exclusive key/current upload ID
    // is durable reconciliation intent, including a crash AFTER winner commit.
    // Repeat on every resume: a listing is not proof a late writer has closed.
    for (const id of await this.storage.listMultipartForKey(
      snapshot.originalKey,
    )) {
      if (id === winner) continue;
      if ((await this.store.currentUpload(snapshot)) !== winner)
        throw new UploadStateConflictException();
      await this.storage.abortMultipart(snapshot.originalKey, id);
    }
    // Never release the reservation or mark the external writer stopped here.
  }

  private async initialize(snapshot: UploadSnapshot): Promise<void> {
    const lease = await this.store.claim(snapshot);
    if (!lease) throw new UploadStateConflictException();
    let remoteAttempt = lease.reconcile;
    let timer: ReturnType<typeof setInterval> | undefined;
    let heartbeat = Promise.resolve();
    let heartbeatFailed = false;
    try {
      const reservation = await this.admission.resumeInitiation(
        this.options.storageTarget,
        snapshot,
      );
      let writer = await this.admission.markExternalWriter(reservation);
      const renew = async (): Promise<void> => {
        await this.store.heartbeat(snapshot, lease.token);
        writer = await this.admission.heartbeat(writer);
      };
      await renew();
      const renewAfter = async (previous: Promise<void>): Promise<void> => {
        await previous;
        if (heartbeatFailed) return;
        try {
          await renew();
        } catch {
          // Timer task records loss; the request joins it before any final CAS
          // and propagates STORAGE_UNAVAILABLE instead of accepting late work.
          heartbeatFailed = true;
        }
      };
      timer = setInterval(() => {
        heartbeat = renewAfter(heartbeat);
      }, VIDEO_CREATION.heartbeatMs);
      // Persisted lease marker precedes remote I/O. Never initiate again after an
      // ambiguous response/crash; discovery alone cannot prove an absent writer.
      remoteAttempt = true;
      let uploads: string[];
      if (lease.reconcile) {
        uploads = await this.storage.listMultipartForKey(snapshot.originalKey);
        if (uploads.length === 0) throw new StorageOperationException();
      } else {
        uploads = [
          await this.storage.createMultipart(snapshot.originalKey, {
            'video-id': snapshot.videoId,
            'session-id': snapshot.sessionId,
            generation: String(snapshot.generation),
            'declared-size': snapshot.expectedSize,
          }),
        ];
      }
      clearInterval(timer);
      timer = undefined;
      await heartbeat;
      if (heartbeatFailed) throw new StorageOperationException();
      if (!(await this.store.finish(snapshot, lease.token, uploads[0])))
        throw new UploadStateConflictException();
      // Same exclusive key, unknown IDs never exposed for signing. Commit winner
      // before cleanup; CAS losers must never abort the possible winning ID.
      for (const duplicate of uploads.slice(1))
        await this.storage.abortMultipart(snapshot.originalKey, duplicate);
    } catch (error) {
      clearInterval(timer);
      await heartbeat;
      await this.store.defer(snapshot, lease.token, !remoteAttempt);
      throw error;
    } finally {
      clearInterval(timer);
    }
  }
}
