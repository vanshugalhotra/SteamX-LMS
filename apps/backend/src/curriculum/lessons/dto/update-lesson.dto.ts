import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { IsDefinedIfPresent } from '../../../common/decorators/is-defined-if-present.decorator.js';
import { Trim } from '../../../common/decorators/trim.decorator.js';
import { LessonAudience } from '../../../generated/prisma/client.js';

export class UpdateLessonDto {
  @ApiPropertyOptional({ minLength: 1, maxLength: 200 })
  @IsDefinedIfPresent()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional({ enum: LessonAudience })
  @IsDefinedIfPresent()
  @IsEnum(LessonAudience)
  audience?: LessonAudience;
}
