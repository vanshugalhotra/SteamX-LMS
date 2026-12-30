import { ApiProperty } from '@nestjs/swagger';
import { CourseThumbnailDto } from '../../curriculum/courses/dto/course-thumbnail.dto.js';
import { SubscriptionStatus } from '../../entitlement/subscription-term.js';

export class SubscriptionNextTermDto {
  @ApiProperty({ format: 'date' })
  startDate!: string;

  @ApiProperty({ format: 'date' })
  endDate!: string;
}

export class SubscriptionResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  schoolId!: string;

  @ApiProperty({ format: 'uuid' })
  courseId!: string;

  @ApiProperty()
  schoolName!: string;

  @ApiProperty()
  courseTitle!: string;

  @ApiProperty({ type: CourseThumbnailDto })
  courseThumbnail!: CourseThumbnailDto;

  @ApiProperty({ format: 'date' })
  startDate!: string;

  @ApiProperty({ format: 'date' })
  endDate!: string;

  @ApiProperty({ minimum: 1 })
  maxDeliveries!: number;

  @ApiProperty({ format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ enum: SubscriptionStatus })
  status!: SubscriptionStatus;

  @ApiProperty({
    type: 'integer',
    minimum: 0,
    nullable: true,
    description:
      'ACTIVE deliveries for this school and course today. Only on the current (ACTIVE) term; ' +
      'null for UPCOMING and EXPIRED terms.',
  })
  activeDeliveries!: number | null;

  @ApiProperty({
    type: SubscriptionNextTermDto,
    nullable: true,
    description:
      'The term that follows this one for the same school and course, or null when this is the latest. ' +
      'It may start after a gap.',
  })
  nextTerm!: SubscriptionNextTermDto | null;
}
