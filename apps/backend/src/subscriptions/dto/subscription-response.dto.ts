import { ApiProperty } from '@nestjs/swagger';
import { SubscriptionStatus } from '../../entitlement/subscription-term.js';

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
    format: 'date',
    nullable: true,
    description: 'Latest school-course end date plus two years; informational only.',
  })
  retainedUntil!: string | null;

  @ApiProperty({
    type: 'integer',
    minimum: 0,
    nullable: true,
    description:
      'ACTIVE deliveries for this school and course today. Only on the current (ACTIVE) term; ' +
      'null for UPCOMING and EXPIRED terms.',
  })
  activeDeliveries!: number | null;
}
