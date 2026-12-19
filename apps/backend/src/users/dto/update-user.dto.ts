import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { Trim } from '../../common/decorators/trim.decorator.js';
import {
  USER_EMAIL_MAX_LENGTH,
  USER_NAME_MAX_LENGTH,
  USER_PROFILE_TEXT_MAX_LENGTH,
} from '../user-limits.js';

export class UpdateUserDto {
  @ApiPropertyOptional({ maxLength: USER_NAME_MAX_LENGTH })
  @ValidateIf((_object, value) => value !== undefined)
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(USER_NAME_MAX_LENGTH)
  name?: string;

  @ApiPropertyOptional({ maxLength: USER_EMAIL_MAX_LENGTH, nullable: true })
  @IsOptional()
  @Trim({ lowercase: true })
  @IsEmail()
  @MaxLength(USER_EMAIL_MAX_LENGTH)
  email?: string | null;

  @ApiPropertyOptional({ maxLength: USER_PROFILE_TEXT_MAX_LENGTH, nullable: true })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(USER_PROFILE_TEXT_MAX_LENGTH)
  primaryAssignment?: string | null;

  @ApiPropertyOptional({ maxLength: USER_PROFILE_TEXT_MAX_LENGTH, nullable: true })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(USER_PROFILE_TEXT_MAX_LENGTH)
  guardianName?: string | null;

  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  classSectionId?: string;
}
