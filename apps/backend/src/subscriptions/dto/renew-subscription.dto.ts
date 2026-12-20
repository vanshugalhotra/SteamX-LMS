import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsInt, Matches, Max, Min } from 'class-validator';
import { IsDefinedIfPresent } from '../../common/decorators/is-defined-if-present.decorator.js';
import { MAX_DELIVERIES_PER_SUBSCRIPTION } from '../../config/app-constants.js';
import { DATE_ONLY_PATTERN } from './date-only.js';

export class RenewSubscriptionDto {
  @ApiProperty({ format: 'date', example: '2027-06-30' })
  @Matches(DATE_ONLY_PATTERN)
  @IsDateString({ strict: true })
  endDate!: string;

  @ApiPropertyOptional({ format: 'date', example: '2027-07-01' })
  @IsDefinedIfPresent()
  @Matches(DATE_ONLY_PATTERN)
  @IsDateString({ strict: true })
  startDate?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: MAX_DELIVERIES_PER_SUBSCRIPTION, example: 10 })
  @IsDefinedIfPresent()
  @IsInt()
  @Min(1)
  @Max(MAX_DELIVERIES_PER_SUBSCRIPTION)
  maxDeliveries?: number;
}
