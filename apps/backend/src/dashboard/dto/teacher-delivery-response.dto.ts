import { ApiProperty } from '@nestjs/swagger';
import { CourseThumbnailDto } from '../../curriculum/courses/dto/course-thumbnail.dto.js';
import { RELEASE_NUDGE_TYPES, type ReleaseNudge } from '../dashboard.types.js';

export class TeacherDeliveryResponseDto {
  @ApiProperty({ format: 'uuid' })
  deliveryId!: string;

  @ApiProperty()
  label!: string;

  @ApiProperty()
  academicYear!: string;

  @ApiProperty({ format: 'uuid' })
  courseId!: string;

  @ApiProperty()
  courseTitle!: string;

  @ApiProperty({ type: CourseThumbnailDto })
  courseThumbnail!: CourseThumbnailDto;

  @ApiProperty({ format: 'uuid' })
  schoolId!: string;

  @ApiProperty()
  schoolName!: string;

  @ApiProperty({ minimum: 0 })
  enrolledStudents!: number;

  @ApiProperty({ minimum: 0, maximum: 100 })
  averageProgressPercent!: number;

  @ApiProperty({ minimum: 0 })
  ungradedSubmissions!: number;

  @ApiProperty({
    minimum: 0,
    description: 'Released lessons among `totalLessons`; matches the release outline.',
  })
  releasedLessons!: number;

  @ApiProperty({
    minimum: 0,
    description: 'ACTIVE student lessons in ACTIVE modules. Archived lessons are not counted.',
  })
  totalLessons!: number;

  @ApiProperty({ enum: RELEASE_NUDGE_TYPES, nullable: true })
  releaseNudge!: ReleaseNudge | null;

  @ApiProperty({ description: 'Whether the school has access to this course today.' })
  subscriptionActive!: boolean;

  @ApiProperty({ format: 'date', nullable: true })
  subscriptionEndsOn!: string | null;
}
