import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsString,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class SignUploadPartDto {
  @IsInt()
  @Min(1)
  @Max(150)
  partNumber: number;

  /** Canonical base64 MD5 of exactly16 bytes; required as signed Content-MD5. */
  @IsString()
  @Matches(/^[A-Za-z0-9+/]{21}[AQgw]==$/)
  contentMD5: string;
}

export class SignUploadPartsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  @ArrayUnique((part: SignUploadPartDto) => part.partNumber)
  @ValidateNested({ each: true })
  @Type(() => SignUploadPartDto)
  parts: SignUploadPartDto[];
}
