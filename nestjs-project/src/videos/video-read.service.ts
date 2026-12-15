import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ChannelsService } from '../channels/channels.service';
import {
  StorageOperationException,
  StorageService,
} from '../storage/storage.service';
import { Video } from './entities/video.entity';
import {
  InvalidVideoRangeException,
  VideoNotFoundException,
  VideoNotReadyException,
} from './videos.errors';

export type VideoReadKind = 'stream' | 'download' | 'thumbnail';
export interface VideoReadRedirect {
  url: string;
}
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

@Injectable()
export class VideoReadService {
  constructor(
    private readonly db: DataSource,
    private readonly channels: ChannelsService,
    private readonly storage: StorageService,
  ) {}

  async resolve(
    userId: string,
    videoId: string,
    kind: VideoReadKind,
    method: 'GET' | 'HEAD',
    range?: string,
  ): Promise<VideoReadRedirect> {
    // Opaque IDs are stable locators, not capabilities. Never let undefined
    // identities silently remove a TypeORM WHERE predicate.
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
        playback_key: true,
        thumbnail_key: true,
      },
    });
    if (!video) throw new VideoNotFoundException();
    if (video.status !== 'ready') throw new VideoNotReadyException();
    if (method === 'GET') this.validateRange(range);
    const key = kind === 'thumbnail' ? video.thumbnail_key : video.playback_key;
    if (!key) throw new StorageOperationException();
    const disposition = kind === 'download' ? 'attachment' : 'inline';
    const options = {
      contentType: kind === 'thumbnail' ? 'image/jpeg' : 'video/mp4',
      filename: this.filename(
        video.title,
        kind === 'thumbnail' ? 'jpg' : 'mp4',
      ),
    };
    // No original, metadata, bucket or object-key projection. The only bearer
    // output is Location; callers must never log it. No storage requests/bytes
    // pass through the API. Range is deliberately NOT part of the signature.
    const url =
      method === 'HEAD'
        ? await this.storage.signHead(key, { ...options, disposition })
        : await this.storage.signGet(key, disposition, options);
    return { url };
  }

  private validateRange(range: string | undefined): void {
    if (range === undefined) return;
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (
      !match ||
      (!match[1] && !match[2]) ||
      (match[1] && match[2] && BigInt(match[1]) > BigInt(match[2]))
    ) {
      throw new InvalidVideoRangeException();
    }
    // Suffix zero and any out-of-object offset are syntactically valid but may
    // be unsatisfiable: only the storage endpoint returns 206/416.
  }

  private filename(title: string, extension: 'mp4' | 'jpg'): string {
    const clean = Array.from(title.normalize('NFC'))
      .map((character) =>
        /[\p{Cc}\p{Cf}\p{Cs}/\\":;<>|?*]/u.test(character) ? '_' : character,
      )
      .slice(0, 160)
      .join('')
      .replace(/^[.\s]+|[.\s]+$/g, '');
    return `${clean || 'video'}.${extension}`;
  }
}
