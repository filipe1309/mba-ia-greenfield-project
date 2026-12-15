import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsString,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class CompletionPartDto {
  @IsInt()
  @Min(1)
  @Max(150)
  partNumber: number;

  /** Opaque storage ETag, including quotes when supplied by storage. */
  @IsString()
  @Length(1, 256)
  etag: string;
}

export class CompleteUploadSessionDto {
  /** Ordered, contiguous multipart manifest; no media bytes. */
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(150)
  @ArrayUnique((part: CompletionPartDto) => part?.partNumber)
  @ValidateNested({ each: true })
  @Type(() => CompletionPartDto)
  parts: CompletionPartDto[];
}
