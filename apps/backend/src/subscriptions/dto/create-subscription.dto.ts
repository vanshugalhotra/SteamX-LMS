import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsInt, IsUUID, Matches, Max, Min } from 'class-validator';
import { MAX_DELIVERIES_PER_SUBSCRIPTION } from '../../config/app-constants.js';
import { DATE_ONLY_PATTERN } from './date-only.js';

export class CreateSubscriptionDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  schoolId!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  courseId!: string;

  @ApiProperty({ format: 'date', example: '2026-11-01' })
  @Matches(DATE_ONLY_PATTERN)
  @IsDateString({ strict: true })
  startDate!: string;

  @ApiProperty({ format: 'date', example: '2027-06-30' })
  @Matches(DATE_ONLY_PATTERN)
  @IsDateString({ strict: true })
  endDate!: string;

  @ApiProperty({ minimum: 1, maximum: MAX_DELIVERIES_PER_SUBSCRIPTION, example: 10 })
  @IsInt()
  @Min(1)
  @Max(MAX_DELIVERIES_PER_SUBSCRIPTION)
  maxDeliveries!: number;
}
