/** Validates submission-list filters, search, sort and pagination. */
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto.js';
import {
  SearchQuery,
  SortOrderQuery,
  SortQuery,
} from '../../../common/query/list-query.decorators.js';
import type { SortOrder } from '../../../common/query/sort.js';
import {
  STUDENT_SUBMISSION_STATE,
  type StudentSubmissionState,
} from '../../assignment-student-rules.js';

export const SUBMISSION_SORT_KEYS = ['name', 'submitted', 'grade'] as const;
export type SubmissionSortKey = (typeof SUBMISSION_SORT_KEYS)[number];

export class GradingQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: Object.values(STUDENT_SUBMISSION_STATE) })
  @IsOptional()
  @IsEnum(STUDENT_SUBMISSION_STATE)
  state?: StudentSubmissionState;

  @ApiPropertyOptional({ format: 'uuid', description: "Student's current class section" })
  @IsOptional()
  @IsUUID()
  classSectionId?: string;

  @SearchQuery('student name or SteamX ID')
  q?: string;

  @SortQuery(SUBMISSION_SORT_KEYS, 'name')
  sort: SubmissionSortKey = 'name';

  @SortOrderQuery()
  order?: SortOrder;
}
