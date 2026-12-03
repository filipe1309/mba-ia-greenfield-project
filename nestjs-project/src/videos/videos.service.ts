import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ChannelsService } from '../channels/channels.service';
import { Video } from './entities/video.entity';
import { UploadSession } from './entities/upload-session.entity';
import {
  UploadStateConflictException,
  VideoNotFoundException,
} from './videos.errors';
import type {
  UploadSnapshot,
  UploadCreationResult,
  VideoStatusResult,
} from './videos.types';
import { projectMetadata } from './video-status-projection';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
@Injectable()
export class VideosService {
  constructor(
    private readonly db: DataSource,
    private readonly channels: ChannelsService,
  ) {}

  private async owned(userId: string, videoId: string): Promise<Video> {
    if (!uuid.test(userId) || !uuid.test(videoId))
      throw new VideoNotFoundException();
    const channel = await this.channels.findByUserId(userId);
    if (!channel) throw new VideoNotFoundException();
    const video = await this.db.getRepository(Video).findOne({
      where: { id: videoId, channel_id: channel.id },
      select: {
        id: true,
        title: true,
        status: true,
        generation: true,
        original_size: true,
        duration: true,
        metadata: true,
        failure_code: true,
        created_at: true,
        updated_at: true,
        original_key: true,
      },
    });
    if (!video) throw new VideoNotFoundException();
    return video;
  }

  async ownedSession(
    userId: string,
    videoId: string,
    sessionId: string,
  ): Promise<UploadSnapshot> {
    if (!uuid.test(sessionId)) throw new VideoNotFoundException();
    const video = await this.owned(userId, videoId);
    const session = await this.db.getRepository(UploadSession).findOne({
      where: {
        id: sessionId,
        video_id: video.id,
      },
    });
    if (!session) throw new VideoNotFoundException();
    if (session.generation !== video.generation)
      throw new UploadStateConflictException();
    return {
      videoId: video.id,
      sessionId: session.id,
      generation: video.generation,
      originalKey: video.original_key,
      expectedSize: session.expected_size,
      partSize: session.part_size,
      partCount: session.part_count,
      expiresAt: session.expires_at,
      status: session.status,
      videoStatus: video.status,
    };
  }

  async creationResult(
    userId: string,
    videoId: string,
    sessionId: string,
  ): Promise<UploadCreationResult> {
    const snapshot = await this.ownedSession(userId, videoId, sessionId);
    return {
      videoId: snapshot.videoId,
      sessionId: snapshot.sessionId,
      status: snapshot.status,
      videoStatus: snapshot.videoStatus,
      partSize: snapshot.partSize,
      partCount: snapshot.partCount,
      expiresAt: snapshot.expiresAt.toISOString(),
      location: `/videos/${snapshot.videoId}`,
    };
  }

  async status(userId: string, videoId: string): Promise<VideoStatusResult> {
    const video = await this.owned(userId, videoId);
    const session = await this.db
      .getRepository(UploadSession)
      .findOne({ where: { video_id: video.id, generation: video.generation } });
    const base = `/videos/${video.id}`;
    return {
      id: video.id,
      title: video.title,
      status: video.status,
      generation: video.generation,
      size: video.original_size,
      duration: video.duration,
      metadata: projectMetadata(video.metadata),
      failureCode:
        video.failure_code !== null && /^[A-Z_]{1,64}$/.test(video.failure_code)
          ? video.failure_code
          : null,
      createdAt: video.created_at.toISOString(),
      updatedAt: video.updated_at.toISOString(),
      uploadSession: session
        ? {
            id: session.id,
            status: session.status,
            expiresAt: session.expires_at.toISOString(),
          }
        : null,
      streamUrl: video.status === 'ready' ? `${base}/stream` : null,
      downloadUrl: video.status === 'ready' ? `${base}/download` : null,
      thumbnailUrl: video.status === 'ready' ? `${base}/thumbnail` : null,
    };
  }
}
