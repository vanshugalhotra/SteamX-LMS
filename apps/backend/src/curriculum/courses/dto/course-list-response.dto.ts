import { ApiProperty } from '@nestjs/swagger';
import { PaginationResponseDto } from '../../../common/pagination/pagination-response.dto.js';
import { CourseResponseDto } from './course-response.dto.js';

export class CourseListItemDto extends CourseResponseDto {
  @ApiProperty({ minimum: 0, description: 'Modules in any status.' })
  moduleCount!: number;

  @ApiProperty({ minimum: 0, description: 'Lessons in any status.' })
  lessonCount!: number;

  @ApiProperty({ minimum: 0, description: 'ACTIVE lessons.' })
  publishedLessonCount!: number;

  @ApiProperty({ minimum: 0, description: 'ARCHIVED lessons.' })
  archivedLessonCount!: number;
}

export class CourseListResponseDto extends PaginationResponseDto<CourseListItemDto> {
  @ApiProperty({ type: [CourseListItemDto] })
  override items!: CourseListItemDto[];
}
