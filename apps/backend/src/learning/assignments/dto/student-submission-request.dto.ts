/** Validated answer payload for submitting or replacing a student's assignment submission. */
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { ASSIGNMENT_LIMITS } from '../../../assignments/blueprint/constants.js';
import { MAX_SUBMISSION_FILE_BYTES } from '../../../storage/storage.service.js';

export class StudentSubmissionAnswerRequestDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  itemId!: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsUUID()
  selectedOptionId?: string;

  @ApiPropertyOptional({ maxLength: ASSIGNMENT_LIMITS.text.maxLength })
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsString()
  @MaxLength(ASSIGNMENT_LIMITS.text.maxLength)
  answerText?: string;
}

export class StudentSubmissionFileRequestDto {
  @ApiProperty({ maxLength: 1024, description: 'Pending upload key returned by upload init.' })
  @IsString()
  @MaxLength(1024)
  pendingKey!: string;

  @ApiProperty({ maxLength: 255 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  filename!: string;
}

export class StudentSubmissionFileItemRequestDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  itemId!: string;

  @ApiProperty({
    type: [StudentSubmissionFileRequestDto],
    minItems: 1,
    maxItems: ASSIGNMENT_LIMITS.fileUpload.maxFiles,
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(ASSIGNMENT_LIMITS.fileUpload.maxFiles)
  @ValidateNested({ each: true })
  @Type(() => StudentSubmissionFileRequestDto)
  files!: StudentSubmissionFileRequestDto[];
}

export class StudentSubmissionRequestDto {
  @ApiProperty({ type: [StudentSubmissionAnswerRequestDto], maxItems: ASSIGNMENT_LIMITS.maxItems })
  @IsArray()
  @ArrayMaxSize(ASSIGNMENT_LIMITS.maxItems)
  @ValidateNested({ each: true })
  @Type(() => StudentSubmissionAnswerRequestDto)
  answers!: StudentSubmissionAnswerRequestDto[];

  @ApiPropertyOptional({ type: [StudentSubmissionFileItemRequestDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(ASSIGNMENT_LIMITS.maxItems)
  @ValidateNested({ each: true })
  @Type(() => StudentSubmissionFileItemRequestDto)
  files?: StudentSubmissionFileItemRequestDto[];
}

export class StudentSubmissionUploadInitRequestDto {
  @ApiProperty({ maxLength: 255 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  filename!: string;

  @ApiProperty({ maxLength: 100, example: 'application/pdf' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  mimeType!: string;

  @ApiProperty({ minimum: 1, maximum: MAX_SUBMISSION_FILE_BYTES })
  @IsInt()
  @Min(1)
  @Max(MAX_SUBMISSION_FILE_BYTES)
  sizeBytes!: number;
}
