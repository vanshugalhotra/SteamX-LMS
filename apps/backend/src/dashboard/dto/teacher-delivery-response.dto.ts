import { ApiProperty } from '@nestjs/swagger';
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

  @ApiProperty({ minimum: 0 })
  releasedLessons!: number;

  @ApiProperty({ minimum: 0 })
  totalLessons!: number;

  @ApiProperty({ enum: RELEASE_NUDGE_TYPES, nullable: true })
  releaseNudge!: ReleaseNudge | null;

  @ApiProperty({ format: 'date', nullable: true })
  subscriptionEndsOn!: string | null;
}
