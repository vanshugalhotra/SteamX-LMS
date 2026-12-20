/** Validates paging, anchor/state filters and title search for student assignment lists. */
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto.js';
import { SearchQuery } from '../../../common/query/list-query.decorators.js';
import {
  STUDENT_SUBMISSION_STATE,
  type StudentSubmissionState,
} from '../../../assignments/assignment-student-rules.js';

export class StudentAssignmentListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: Object.values(STUDENT_SUBMISSION_STATE),
    description: 'Filters using this student’s own submission only.',
  })
  @IsOptional()
  @IsEnum(STUDENT_SUBMISSION_STATE)
  state?: StudentSubmissionState;

  @ApiPropertyOptional({ format: 'uuid', description: 'Matches the lesson anchor exactly.' })
  @IsOptional()
  @IsUUID()
  lessonId?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Matches the module anchor exactly.' })
  @IsOptional()
  @IsUUID()
  moduleId?: string;

  // Title only: item prompts and options must never be searchable by students.
  @SearchQuery('assignment title')
  q?: string;
}
