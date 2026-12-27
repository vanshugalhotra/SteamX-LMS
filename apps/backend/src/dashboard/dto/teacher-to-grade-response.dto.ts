import { ApiProperty } from '@nestjs/swagger';

export class TeacherToGradeItemDto {
  @ApiProperty({ format: 'uuid' })
  submissionId!: string;

  @ApiProperty({ format: 'uuid' })
  assignmentId!: string;

  @ApiProperty()
  assignmentTitle!: string;

  @ApiProperty({ format: 'uuid' })
  deliveryId!: string;

  @ApiProperty()
  deliveryLabel!: string;

  @ApiProperty()
  courseTitle!: string;

  @ApiProperty({ format: 'uuid' })
  studentId!: string;

  @ApiProperty()
  studentName!: string;

  @ApiProperty({ format: 'date-time' })
  submittedAt!: string;

  @ApiProperty()
  isLate!: boolean;
}

export class TeacherToGradeAssignmentDto {
  @ApiProperty({ format: 'uuid' })
  assignmentId!: string;

  @ApiProperty()
  assignmentTitle!: string;

  @ApiProperty({ format: 'uuid' })
  deliveryId!: string;

  @ApiProperty()
  deliveryLabel!: string;

  @ApiProperty()
  courseTitle!: string;

  @ApiProperty({ minimum: 1, description: 'Submissions of this assignment awaiting grading.' })
  waitingCount!: number;

  @ApiProperty({ format: 'date-time' })
  oldestSubmittedAt!: string;
}

export class TeacherToGradeResponseDto {
  @ApiProperty({ minimum: 0, description: 'All submissions awaiting grading, not assignments.' })
  total!: number;

  @ApiProperty({
    type: [TeacherToGradeItemDto],
    deprecated: true,
    description: 'One item per submission. Use `assignments`.',
  })
  items!: TeacherToGradeItemDto[];

  @ApiProperty({
    type: [TeacherToGradeAssignmentDto],
    description: 'One item per assignment, longest waiting first, at most 10.',
  })
  assignments!: TeacherToGradeAssignmentDto[];
}
