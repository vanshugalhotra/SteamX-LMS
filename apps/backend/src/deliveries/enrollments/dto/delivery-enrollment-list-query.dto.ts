import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { EnrollmentStatus } from '../../../generated/prisma/client.js';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto.js';
import {
  SearchQuery,
  SortOrderQuery,
  SortQuery,
} from '../../../common/query/list-query.decorators.js';
import type { SortOrder } from '../../../common/query/sort.js';

export const ENROLLMENT_SORT_KEYS = ['name', 'enrolled'] as const;
export type EnrollmentSortKey = (typeof ENROLLMENT_SORT_KEYS)[number];

/** Filters, searches and sorts one delivery's enrollment history. */
export class DeliveryEnrollmentListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: EnrollmentStatus })
  @IsOptional()
  @IsEnum(EnrollmentStatus)
  status?: EnrollmentStatus;

  @ApiPropertyOptional({ format: 'uuid', description: "Student's current class section" })
  @IsOptional()
  @IsUUID()
  classSectionId?: string;

  @SearchQuery('student name or SteamX ID')
  q?: string;

  @SortQuery(ENROLLMENT_SORT_KEYS, 'name')
  sort: EnrollmentSortKey = 'name';

  @SortOrderQuery()
  order?: SortOrder;
}
