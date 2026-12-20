import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsOptional, IsUUID, Matches } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto.js';
import {
  SearchQuery,
  SortOrderQuery,
  SortQuery,
} from '../../common/query/list-query.decorators.js';
import type { SortOrder } from '../../common/query/sort.js';
import { SubscriptionStatus } from '../../entitlement/subscription-term.js';
import { DATE_ONLY_PATTERN } from './date-only.js';

export const SUBSCRIPTION_SORT_KEYS = ['start', 'end', 'school', 'course'] as const;
export type SubscriptionSortKey = (typeof SUBSCRIPTION_SORT_KEYS)[number];

export class SubscriptionListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  schoolId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  courseId?: string;

  @ApiPropertyOptional({ enum: SubscriptionStatus })
  @IsOptional()
  @IsEnum(SubscriptionStatus)
  status?: SubscriptionStatus;

  @ApiPropertyOptional({ format: 'date', description: 'Terms ending on or after this date' })
  @IsOptional()
  @Matches(DATE_ONLY_PATTERN)
  @IsDateString({ strict: true })
  endFrom?: string;

  @ApiPropertyOptional({
    format: 'date',
    description: 'Terms ending on or before this date; must not be before endFrom',
  })
  @IsOptional()
  @Matches(DATE_ONLY_PATTERN)
  @IsDateString({ strict: true })
  endTo?: string;

  @SearchQuery('school name, school code or course title')
  q?: string;

  @SortQuery(SUBSCRIPTION_SORT_KEYS, 'start')
  sort: SubscriptionSortKey = 'start';

  @SortOrderQuery()
  order?: SortOrder;
}
