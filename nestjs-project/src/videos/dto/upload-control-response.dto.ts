import { ApiProperty } from '@nestjs/swagger';

export class UploadSessionCreatedDto {
  @ApiProperty({ format: 'uuid' }) videoId: string;
  @ApiProperty({ format: 'uuid' }) sessionId: string;
  @ApiProperty({ enum: ['initiating', 'uploading'] }) status: string;
  @ApiProperty({ enum: ['draft'] }) videoStatus: string;
  @ApiProperty({ example: 67108864 }) partSize: number;
  @ApiProperty({ minimum: 1, maximum: 150 }) partCount: number;
  @ApiProperty({ format: 'date-time' }) expiresAt: string;
  @ApiProperty() location: string;
}
export class PartHeadersDto {
  @ApiProperty() 'Content-MD5': string;
}
export class SignedPartDto {
  @ApiProperty() partNumber: number;
  @ApiProperty({ description: 'Private bearer URL; never log it.' })
  url: string;
  @ApiProperty({ format: 'date-time' }) expiresAt: string;
  @ApiProperty({ type: PartHeadersDto }) headers: PartHeadersDto;
}
export class SignedPartsDto {
  @ApiProperty({ type: [SignedPartDto], minItems: 1, maxItems: 12 })
  parts: SignedPartDto[];
}
export class StoredPartDto {
  @ApiProperty() partNumber: number;
  @ApiProperty() etag: string;
  @ApiProperty({ description: 'Decimal byte string.' }) size: string;
}
export class StoredPartsDto {
  @ApiProperty({ type: [StoredPartDto], maxItems: 150 }) parts: StoredPartDto[];
}
export class PublicUploadSessionDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({
    enum: [
      'initiating',
      'uploading',
      'completing',
      'completed',
      'aborting',
      'aborted',
      'expired',
    ],
  })
  status: string;
  @ApiProperty({ format: 'date-time' }) expiresAt: string;
}
export class VideoStatusDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({ minLength: 1, maxLength: 255 }) title: string;
  @ApiProperty({ enum: ['draft', 'processing', 'ready', 'failed'] })
  status: string;
  @ApiProperty() generation: number;
  @ApiProperty() size: string;
  @ApiProperty({ nullable: true, type: Number }) duration: number | null;
  @ApiProperty({
    nullable: true,
    type: 'object',
    additionalProperties: true,
    description:
      'Whitelisted validated original/playback media metadata; null before processing.',
  })
  metadata: object | null;
  @ApiProperty({ nullable: true, type: String }) failureCode: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt: string;
  @ApiProperty({ format: 'date-time' }) updatedAt: string;
  @ApiProperty({ nullable: true, type: PublicUploadSessionDto })
  uploadSession: PublicUploadSessionDto | null;
  @ApiProperty({ nullable: true, type: String }) streamUrl: string | null;
  @ApiProperty({ nullable: true, type: String }) downloadUrl: string | null;
  @ApiProperty({ nullable: true, type: String }) thumbnailUrl: string | null;
}
