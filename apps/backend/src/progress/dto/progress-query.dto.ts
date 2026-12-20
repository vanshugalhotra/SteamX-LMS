import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { EnrollmentStatus } from '../../generated/prisma/client.js';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto.js';
import {
  SearchQuery,
  SortOrderQuery,
  SortQuery,
} from '../../common/query/list-query.decorators.js';
import type { SortOrder } from '../../common/query/sort.js';

export const PROGRESS_SORT_KEYS = ['name', 'class', 'completion'] as const;
export type ProgressSortKey = (typeof PROGRESS_SORT_KEYS)[number];

/** Filters teacher progress by one enrollment status (ACTIVE by default), class and search. */
export class ProgressQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: EnrollmentStatus, default: EnrollmentStatus.ACTIVE })
  @IsOptional()
  @IsEnum(EnrollmentStatus)
  status?: EnrollmentStatus;

  @ApiPropertyOptional({ format: 'uuid', description: "Student's current class section" })
  @IsOptional()
  @IsUUID()
  classSectionId?: string;

  @SearchQuery('student name or SteamX ID')
  q?: string;

  // `completion` orders by released lessons completed, least first by default.
  @SortQuery(PROGRESS_SORT_KEYS, 'name')
  sort: ProgressSortKey = 'name';

  @SortOrderQuery()
  order?: SortOrder;
}
