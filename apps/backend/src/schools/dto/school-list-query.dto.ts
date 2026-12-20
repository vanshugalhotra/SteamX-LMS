import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { SchoolStatus } from '../../generated/prisma/client.js';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto.js';
import {
  SearchQuery,
  SortOrderQuery,
  SortQuery,
} from '../../common/query/list-query.decorators.js';
import type { SortOrder } from '../../common/query/sort.js';

export const SCHOOL_SORT_KEYS = ['name', 'code', 'created'] as const;
export type SchoolSortKey = (typeof SCHOOL_SORT_KEYS)[number];

export class SchoolListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: SchoolStatus })
  @IsOptional()
  @IsEnum(SchoolStatus)
  status?: SchoolStatus;

  @SearchQuery('name, code, street address, city or state')
  q?: string;

  @SortQuery(SCHOOL_SORT_KEYS, 'name')
  sort: SchoolSortKey = 'name';

  @SortOrderQuery()
  order?: SortOrder;
}
