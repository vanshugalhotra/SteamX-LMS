import { ApiProperty } from '@nestjs/swagger';

export class StudentAssignmentItemDto {
  @ApiProperty({ format: 'uuid' })
  assignmentId!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ format: 'uuid' })
  deliveryId!: string;

  @ApiProperty()
  deliveryLabel!: string;

  @ApiProperty()
  courseTitle!: string;

  @ApiProperty({ format: 'date-time' })
  dueAt!: string;

  @ApiProperty({ enum: ['OVERDUE', 'DUE_SOON', 'PENDING'] })
  status!: 'OVERDUE' | 'DUE_SOON' | 'PENDING';

  @ApiProperty({ format: 'uuid', nullable: true })
  moduleId!: string | null;

  @ApiProperty({ format: 'uuid', nullable: true })
  lessonId!: string | null;
}

export class StudentAssignmentsResponseDto {
  @ApiProperty({ minimum: 0 })
  total!: number;

  @ApiProperty({ type: StudentAssignmentItemDto, isArray: true })
  items!: StudentAssignmentItemDto[];
}
