import { ApiProperty } from '@nestjs/swagger';
import { CourseThumbnailDto } from '../../curriculum/courses/dto/course-thumbnail.dto.js';

export class LearningCourseSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ nullable: true })
  description!: string | null;

  @ApiProperty({ type: CourseThumbnailDto })
  thumbnail!: CourseThumbnailDto;
}

export class LearningCourseResponseDto {
  @ApiProperty({ format: 'uuid' })
  deliveryId!: string;

  @ApiProperty({ type: LearningCourseSummaryDto })
  course!: LearningCourseSummaryDto;

  @ApiProperty({ minLength: 1, maxLength: 100 })
  label!: string;

  @ApiProperty({ example: '2026-27' })
  academicYear!: string;

  @ApiProperty({ minimum: 0 })
  totalLessons!: number;

  @ApiProperty({ minimum: 0 })
  completedLessons!: number;

  @ApiProperty()
  subscriptionActive!: boolean;
}
