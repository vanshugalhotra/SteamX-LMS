import { ApiProperty } from '@nestjs/swagger';
import { CourseThumbnailDto } from '../../curriculum/courses/dto/course-thumbnail.dto.js';

export enum StudentCourseState {
  ACCESS_ENDED = 'ACCESS_ENDED',
  NOTHING_RELEASED = 'NOTHING_RELEASED',
  UP_TO_DATE = 'UP_TO_DATE',
  IN_PROGRESS = 'IN_PROGRESS',
}

export class StudentCourseNextLessonDto {
  @ApiProperty({ format: 'uuid' })
  lessonId!: string;

  @ApiProperty({ format: 'uuid' })
  moduleId!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  moduleTitle!: string;
}

export class StudentCourseResponseDto {
  @ApiProperty({ format: 'uuid' })
  deliveryId!: string;

  @ApiProperty()
  deliveryLabel!: string;

  @ApiProperty({ format: 'uuid' })
  courseId!: string;

  @ApiProperty()
  courseTitle!: string;

  @ApiProperty({ type: CourseThumbnailDto })
  courseThumbnail!: CourseThumbnailDto;

  @ApiProperty({ enum: StudentCourseState })
  state!: StudentCourseState;

  @ApiProperty({ minimum: 0 })
  completedLessons!: number;

  @ApiProperty({ minimum: 0 })
  releasedLessons!: number;

  @ApiProperty({ minimum: 0, maximum: 100 })
  progressPercent!: number;

  @ApiProperty({ type: StudentCourseNextLessonDto, nullable: true })
  nextLesson!: StudentCourseNextLessonDto | null;

  @ApiProperty({
    minimum: 0,
    description: 'Visible assignments the student has not submitted. 0 once access has ended.',
  })
  assignmentsToDo!: number;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'Earliest due date of that work. Can be in the past: late work is accepted.',
  })
  nextDueAt!: string | null;
}
