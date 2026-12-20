/**
 * Validates class-section fields accepted when creating a section.
 */
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsUUID, MaxLength } from 'class-validator';
import { IsDefinedIfPresent } from '../../common/decorators/is-defined-if-present.decorator.js';
import { Trim } from '../../common/decorators/trim.decorator.js';

export class CreateClassSectionDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsDefinedIfPresent()
  @IsUUID()
  schoolId?: string;

  @ApiProperty({ maxLength: 50 })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  className!: string;

  @ApiPropertyOptional({ maxLength: 50 })
  @Trim()
  @IsDefinedIfPresent()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  sectionName?: string;
}
