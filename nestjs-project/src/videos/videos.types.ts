import type { UploadSession } from './entities/upload-session.entity';
import type { Video } from './entities/video.entity';
import type { VideoMetadata } from './video-metadata';
export interface UploadCreationInput {
  title: string;
  size: string;
  filename: string;
}
export interface UploadSnapshot {
  videoId: string;
  sessionId: string;
  generation: number;
  originalKey: string;
  expectedSize: string;
  partSize: number;
  partCount: number;
  expiresAt: Date;
  status: UploadSession['status'];
  videoStatus: Video['status'];
}
export interface UploadCreationResult {
  videoId: string;
  sessionId: string;
  status: UploadSession['status'];
  videoStatus: Video['status'];
  partSize: number;
  partCount: number;
  expiresAt: string;
  location: string;
}
export interface VideoStatusResult {
  id: string;
  title: string;
  status: Video['status'];
  generation: number;
  size: string;
  duration: number | null;
  metadata: VideoMetadata | null;
  failureCode: string | null;
  createdAt: string;
  updatedAt: string;
  uploadSession: {
    id: string;
    status: UploadSession['status'];
    expiresAt: string;
  } | null;
  streamUrl: string | null;
  downloadUrl: string | null;
  thumbnailUrl: string | null;
}
