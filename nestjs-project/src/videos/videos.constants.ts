export const UPLOAD_CREATION_OPTIONS = Symbol('UPLOAD_CREATION_OPTIONS');
export interface UploadCreationOptions {
  storageTarget: string;
}
export const VIDEO_ID_FACTORY = Symbol('VIDEO_ID_FACTORY');
export const VIDEO_CREATION = {
  leaseSeconds: 60,
  heartbeatMs: 15000,
  collisionAttempts: 5,
} as const;
