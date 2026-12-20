import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { IsDefinedIfPresent } from '../../common/decorators/is-defined-if-present.decorator.js';
import { Trim } from '../../common/decorators/trim.decorator.js';
import { USER_NAME_MAX_LENGTH, USER_PROFILE_TEXT_MAX_LENGTH } from '../user-limits.js';
import { PasswordInput } from '../../common/decorators/password-input.decorator.js';
import {
  MAX_PASSWORD_CHARACTERS,
  MIN_PASSWORD_CHARACTERS,
} from '../../common/validators/password-policy.js';

export class CreateStudentDto {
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

  @PasswordInput({
    minLength: MIN_PASSWORD_CHARACTERS,
    maxLength: MAX_PASSWORD_CHARACTERS,
  })
  password!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  classSectionId!: string;

  @ApiPropertyOptional({ maxLength: USER_PROFILE_TEXT_MAX_LENGTH, nullable: true })
  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(USER_PROFILE_TEXT_MAX_LENGTH)
  guardianName?: string | null;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsDefinedIfPresent()
  @IsUUID()
  schoolId?: string;
}
