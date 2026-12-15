import { ApiProperty } from '@nestjs/swagger';

export class UploadCompletionResponseDto {
  @ApiProperty({ format: 'uuid' }) videoId: string;
  @ApiProperty({ format: 'uuid' }) sessionId: string;
  @ApiProperty({ enum: ['completing', 'completed'] }) status: string;
  @ApiProperty({ enum: ['draft', 'processing', 'ready', 'failed'] })
  videoStatus: string;
}
