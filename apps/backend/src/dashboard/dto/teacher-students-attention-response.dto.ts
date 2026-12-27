import { ApiProperty } from '@nestjs/swagger';

export class TeacherStudentAttentionItemDto {
  @ApiProperty({ format: 'uuid' })
  studentId!: string;

  @ApiProperty()
  studentName!: string;

  @ApiProperty({ format: 'uuid' })
  deliveryId!: string;

  @ApiProperty()
  deliveryLabel!: string;

  @ApiProperty()
  courseTitle!: string;

  @ApiProperty({ enum: ['INACTIVE', 'OVERDUE_NOT_SUBMITTED'] })
  reason!: 'INACTIVE' | 'OVERDUE_NOT_SUBMITTED';

  @ApiProperty({
    format: 'date-time',
    nullable: true,
    description:
      'Last lesson completion, or the enrollment date. Set when the student is inactive, also next to overdue work; null otherwise.',
  })
  lastActivityAt!: string | null;

  @ApiProperty({ minimum: 0, nullable: true })
  overdueCount!: number | null;
}

export class TeacherStudentsAttentionResponseDto {
  @ApiProperty({ minimum: 0 })
  total!: number;

  @ApiProperty({ type: [TeacherStudentAttentionItemDto] })
  items!: TeacherStudentAttentionItemDto[];
}
