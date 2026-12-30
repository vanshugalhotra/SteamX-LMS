import { ApiProperty } from '@nestjs/swagger';
import { ContentStatus, LessonAudience } from '../../../generated/prisma/client.js';
import { CourseThumbnailDto } from '../../courses/dto/course-thumbnail.dto.js';

export class CourseOutlineLessonDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ maxLength: 200 })
  title!: string;

  @ApiProperty({ minimum: 1 })
  position!: number;

  @ApiProperty({ enum: ContentStatus })
  status!: ContentStatus;

  @ApiProperty({ enum: LessonAudience })
  audience!: LessonAudience;

  @ApiProperty({
    minimum: 0,
    description: 'ACTIVE deliveries, across all schools, where the lesson is released.',
  })
  releaseCount!: number;

  @ApiProperty({
    minimum: 0,
    description: 'Top-level content blocks; a two-column block counts as one. 0 means empty.',
  })
  blockCount!: number;
}

export class CourseOutlineModuleDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ maxLength: 200 })
  title!: string;

  @ApiProperty({ minimum: 1 })
  position!: number;

  @ApiProperty({ enum: ContentStatus })
  status!: ContentStatus;

  @ApiProperty({ type: () => [CourseOutlineLessonDto] })
  lessons!: CourseOutlineLessonDto[];
}

export class CourseOutlineCourseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ maxLength: 200 })
  title!: string;

  @ApiProperty({ type: String, nullable: true, maxLength: 2000 })
  description!: string | null;

  @ApiProperty({ type: CourseThumbnailDto })
  thumbnail!: CourseThumbnailDto;

  @ApiProperty({ enum: ContentStatus })
  status!: ContentStatus;
}

export class CourseOutlineResponseDto {
  @ApiProperty({ type: () => CourseOutlineCourseDto })
  course!: CourseOutlineCourseDto;

  @ApiProperty({ type: () => [CourseOutlineModuleDto] })
  modules!: CourseOutlineModuleDto[];
}
