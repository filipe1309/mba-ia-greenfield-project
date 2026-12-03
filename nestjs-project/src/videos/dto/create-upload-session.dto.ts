import { Transform } from 'class-transformer';
import { IsString, Length, Matches } from 'class-validator';
import type { UploadCreationInput } from '../videos.types';

export class CreateUploadSessionDto implements UploadCreationInput {
  /** Explicit video title, trimmed before validation; never inferred from filename. */
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, 255)
  title: string;

  /** Original size as a decimal byte string, from 1 to 10000000000. */
  @IsString()
  @Matches(/^[1-9]\d{0,10}$/)
  size: string;

  /** Client filename, separate from the mandatory video title. */
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, 255)
  // Control bytes are deliberately forbidden in client filenames.
  // eslint-disable-next-line no-control-regex
  @Matches(/^[^/\\\x00-\x1f\x7f]+$/)
  filename: string;
}
