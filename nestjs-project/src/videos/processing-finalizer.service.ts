import { Injectable } from '@nestjs/common';
import { join } from 'node:path';
import { DataSource } from 'typeorm';
import { assertMediaQualification } from '../media/media-core';
import { assertSameFileEvidence } from '../media/media-file-evidence';
import { ProcessingFenceError } from '../processing/processing-job';
import {
  assertCurrentSourceTransferReceipt,
  type SourceTransferPermit,
} from '../storage/worker-source-transfer';
import {
  assertFinalizationArtifactReceipt,
  type ArtifactUploadPermit,
} from '../storage/worker-artifact-upload';
import type { ExecutionClaim } from './processing-execution-store.service';
import { snapshotExecution } from './processing-execution-identity';
import { commitProcessingReady } from './processing-ready-commit';

export interface FinalizationInput {
  readonly claim: ExecutionClaim;
  readonly media: unknown;
  readonly source: unknown;
  readonly playback: unknown;
  readonly thumbnail: unknown;
  readonly sourcePermit: SourceTransferPermit;
  readonly artifactPermit: ArtifactUploadPermit;
}

interface Candidate {
  readonly claim: ExecutionClaim;
  readonly playbackKey: string;
  readonly thumbnailKey: string;
  readonly playbackBytes: string;
  readonly originalBytes: string;
  readonly sha256: string;
  readonly duration: number;
  readonly metadata: string;
}

/** Videos-owned atomic success transition. Internal module trust only: inputs
 * must be issued in this process by MediaCore and transfer primitives. Trusted
 * callers retain exclusive artifact ownership and ALL reservations throughout
 * settlement. No I/O, deletion, failure transition, admission or release here.
 * Advanced proof path retained; production worker uses the lean finalizer
 * and the same internal fenced transaction helper. */
@Injectable()
export class ProcessingFinalizerService {
  constructor(private readonly db: DataSource) {}

  async finalize(input: FinalizationInput): Promise<'committed' | 'replayed'> {
    // Capture every public reference synchronously; auth/snapshot before locks.
    const { media, source, playback, thumbnail, sourcePermit, artifactPermit } =
      input;
    const claim = snapshotExecution(input.claim);
    const qualified = assertMediaQualification(media);
    const original = await assertCurrentSourceTransferReceipt(
      source,
      sourcePermit,
      claim,
    );
    // Qualification must consume THIS issued source, not a same-path, copied,
    // same-byte or separately issued receipt. No new durable token is needed.
    if (
      qualified.source !== original.receipt ||
      original.receipt.identity.size !== original.receipt.bytes
    )
      throw new ProcessingFenceError();
    assertSameFileEvidence(qualified.sourceEvidence, {
      identity: original.receipt.identity,
      sha256: original.receipt.sha256,
    });
    const mp4 = await assertFinalizationArtifactReceipt(
      playback,
      artifactPermit,
      {
        claim,
        path: qualified.playbackPath,
        bytes: qualified.playbackSize,
        sessionId: original.sessionId,
        role: 'playback',
        evidence: qualified.playback,
      },
    );
    const jpeg = await assertFinalizationArtifactReceipt(
      thumbnail,
      artifactPermit,
      {
        claim,
        path: qualified.thumbnailPath,
        bytes: qualified.thumbnailSize,
        sessionId: original.sessionId,
        role: 'thumbnail',
        evidence: qualified.thumbnail,
      },
    );
    if (
      qualified.playbackPath !== join(original.cwd, 'playback.mp4') ||
      ![
        join(original.cwd, 'thumbnail.jpg'),
        join(original.cwd, 'thumbnail-fallback.jpg'),
      ].includes(qualified.thumbnailPath) ||
      mp4.attemptId !== jpeg.attemptId ||
      mp4.bucket !== jpeg.bucket ||
      mp4.key === jpeg.key ||
      !qualified.metadata.playback ||
      !/^[a-f0-9]{64}$/.test(original.receipt.sha256)
    )
      throw new ProcessingFenceError();
    const candidate: Candidate = Object.freeze({
      claim,
      playbackKey: mp4.key,
      thumbnailKey: jpeg.key,
      playbackBytes: mp4.bytes.toString(),
      originalBytes: original.receipt.bytes.toString(),
      sha256: original.receipt.sha256,
      duration: qualified.metadata.playback.duration,
      metadata: JSON.stringify(qualified.metadata),
    });
    return await commitProcessingReady(this.db, candidate);
  }
}
