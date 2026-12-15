import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PHASE03_DEFAULTS as defaults } from '../config/phase03.constants';
import { playbackMatchesSchema } from '../processing/lean-media-tools';
import { ProcessingFenceError } from '../processing/processing-job';
import type { ExecutionClaim } from './processing-execution-store.service';
import { snapshotExecution } from './processing-execution-identity';
import { commitProcessingReady } from './processing-ready-commit';
import type { VideoMetadata } from './video-metadata';

export interface LeanProcessingResult {
  readonly claim: ExecutionClaim;
  readonly originalBytes: number;
  readonly playbackBytes: number;
  readonly thumbnailBytes: number;
  readonly sha256: string;
  readonly playbackKey: string;
  readonly thumbnailKey: string;
  readonly metadata: VideoMetadata;
}

/** Trusted worker boundary: metadata is from local ffprobe, SHA from streamed
 * input and artifact sizes from completed uploads/HEAD. No invented receipts.
 * This service is never exposed by the API or as a generic ready setter. */
@Injectable()
export class LeanProcessingFinalizerService {
  constructor(private readonly db: DataSource) {}

  async finalize(result: LeanProcessingResult): Promise<void> {
    const claim = snapshotExecution(result.claim);
    const prefix = `processed/${claim.payload.videoId}/g${claim.payload.generation}/f${claim.fence}/a${claim.attempt}/`;
    const suffix = result.playbackKey.slice(prefix.length);
    if (
      !result.playbackKey.startsWith(prefix) ||
      !/^[a-f0-9-]{36}\/playback\.mp4$/.test(suffix) ||
      result.thumbnailKey !==
        result.playbackKey.replace(/playback\.mp4$/, 'thumbnail.jpg') ||
      !Number.isSafeInteger(result.originalBytes) ||
      result.originalBytes <= 0 ||
      result.originalBytes > defaults.maxUploadBytes ||
      !Number.isSafeInteger(result.playbackBytes) ||
      result.playbackBytes <= 0 ||
      !Number.isSafeInteger(result.thumbnailBytes) ||
      result.thumbnailBytes <= 0 ||
      result.thumbnailBytes > defaults.thumbnailMaxBytes ||
      !/^[a-f0-9]{64}$/.test(result.sha256) ||
      !result.metadata.playback ||
      !playbackMatchesSchema(result.metadata.playback)
    ) {
      throw new ProcessingFenceError();
    }
    const metadata = JSON.stringify(result.metadata);
    if (Buffer.byteLength(metadata) > 65_536) throw new ProcessingFenceError();
    await commitProcessingReady(
      this.db,
      Object.freeze({
        claim,
        playbackKey: result.playbackKey,
        thumbnailKey: result.thumbnailKey,
        originalBytes: String(result.originalBytes),
        playbackBytes: String(result.playbackBytes),
        sha256: result.sha256,
        duration: result.metadata.playback.duration,
        metadata,
      }),
    );
  }
}
