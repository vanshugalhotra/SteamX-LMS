import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { IsDefinedIfPresent } from '../../common/decorators/is-defined-if-present.decorator.js';
import { Trim } from '../../common/decorators/trim.decorator.js';
import {
  USER_EMAIL_MAX_LENGTH,
  USER_NAME_MAX_LENGTH,
  USER_PROFILE_TEXT_MAX_LENGTH,
} from '../user-limits.js';
import { NewPasswordInput } from '../../common/decorators/password-input.decorator.js';

export class CreateTeacherDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Optional client-supplied primary key.' })
  @IsDefinedIfPresent()
  @IsUUID()
  id?: string;

  @ApiProperty({ maxLength: USER_NAME_MAX_LENGTH })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(USER_NAME_MAX_LENGTH)
  name!: string;

  @ApiPropertyOptional({ maxLength: USER_EMAIL_MAX_LENGTH, nullable: true })
  @Trim({ lowercase: true })
  @IsOptional()
  @IsEmail()
  @MaxLength(USER_EMAIL_MAX_LENGTH)
  email?: string | null;

  @NewPasswordInput()
  password!: string;

  @ApiPropertyOptional({ maxLength: USER_PROFILE_TEXT_MAX_LENGTH, nullable: true })
  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(USER_PROFILE_TEXT_MAX_LENGTH)
  primaryAssignment?: string | null;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsDefinedIfPresent()
  @IsUUID()
  schoolId?: string;
}
