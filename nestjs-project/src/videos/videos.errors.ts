import { DomainException } from '../common/exceptions/domain.exception';
export class UploadManifestConflictException extends DomainException {
  constructor() {
    super(
      'UPLOAD_MANIFEST_CONFLICT',
      409,
      'Upload manifest conflicts with stored parts or frozen intent',
    );
  }
}
export class InvalidUploadPartsException extends DomainException {
  constructor() {
    super('INVALID_UPLOAD_PARTS', 400, 'Upload parts are invalid');
  }
}
export class InvalidVideoTitleException extends DomainException {
  constructor() {
    super(
      'INVALID_VIDEO_TITLE',
      400,
      'Video title must contain 1 to 255 characters after trimming',
    );
  }
}
export class VideoNotFoundException extends DomainException {
  constructor() {
    super('VIDEO_NOT_FOUND', 404, 'Video was not found');
  }
}
export class VideoNotReadyException extends DomainException {
  constructor() {
    super('VIDEO_NOT_READY', 409, 'Video is not ready');
  }
}
export class InvalidVideoRangeException extends DomainException {
  constructor() {
    super('INVALID_RANGE', 400, 'A single valid byte range is required');
  }
}
export class ChannelNotAvailableException extends DomainException {
  constructor() {
    super('CHANNEL_NOT_AVAILABLE', 409, 'Channel is not available');
  }
}
export class UploadStateConflictException extends DomainException {
  constructor() {
    super(
      'UPLOAD_STATE_CONFLICT',
      409,
      'Upload state or claim is incompatible',
    );
  }
}
export class InvalidUploadSizeException extends DomainException {
  constructor() {
    super(
      'INVALID_UPLOAD_SIZE',
      400,
      'Upload size must be a decimal string from 1 to 10000000000',
    );
  }
}
