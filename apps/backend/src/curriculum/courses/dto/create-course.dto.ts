import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { Trim } from '../../../common/decorators/trim.decorator.js';
import { COURSE_THUMBNAIL_KEYS, type CourseThumbnailKey } from './course-thumbnail.dto.js';

export class CreateCourseDto {
  @ApiProperty({ minLength: 1, maxLength: 200 })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  // A blank description means "no description", so store null rather than an empty string.
  @ApiPropertyOptional({
    type: String,
    maxLength: 2000,
    nullable: true,
    description: 'Trimmed; blank becomes null.',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @ApiPropertyOptional({
    type: String,
    enum: COURSE_THUMBNAIL_KEYS,
    nullable: true,
    description: 'Ready-made thumbnail; null clears it.',
  })
  @IsOptional()
  @IsIn(COURSE_THUMBNAIL_KEYS)
  thumbnailKey?: CourseThumbnailKey | null;
}
