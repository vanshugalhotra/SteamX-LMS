import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto.js';
import {
  SearchQuery,
  SortOrderQuery,
  SortQuery,
} from '../../../common/query/list-query.decorators.js';
import type { SortOrder } from '../../../common/query/sort.js';
import { ContentStatus } from '../../../generated/prisma/client.js';

export const COURSE_SORT_KEYS = ['title', 'created', 'updated'] as const;
export type CourseSortKey = (typeof COURSE_SORT_KEYS)[number];

export class CourseListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ContentStatus })
  @IsOptional()
  @IsEnum(ContentStatus)
  status?: ContentStatus;

  @SearchQuery('course title')
  q?: string;

  @SortQuery(COURSE_SORT_KEYS, 'title')
  sort: CourseSortKey = 'title';

  @SortOrderQuery()
  order?: SortOrder;
}
