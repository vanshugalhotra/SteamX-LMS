import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsInt, Matches, Max, Min, ValidateIf } from 'class-validator';
import { MAX_DELIVERIES_PER_SUBSCRIPTION } from '../../config/app-constants.js';
import { DATE_ONLY_PATTERN } from './date-only.js';

export class RenewSubscriptionDto {
  @ApiProperty({ format: 'date', example: '2027-06-30' })
  @Matches(DATE_ONLY_PATTERN)
  @IsDateString({ strict: true })
  endDate!: string;

  @ApiPropertyOptional({ format: 'date', example: '2027-07-01' })
  @ValidateIf((_object, value) => value !== undefined)
  @Matches(DATE_ONLY_PATTERN)
  @IsDateString({ strict: true })
  startDate?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: MAX_DELIVERIES_PER_SUBSCRIPTION, example: 10 })
  @ValidateIf((_object, value) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(MAX_DELIVERIES_PER_SUBSCRIPTION)
  maxDeliveries?: number;
}
