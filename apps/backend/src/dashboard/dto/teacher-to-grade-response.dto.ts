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

export class TeacherToGradeResponseDto {
  @ApiProperty({ minimum: 0 })
  total!: number;

  @ApiProperty({ type: TeacherToGradeItemDto, isArray: true })
  items!: TeacherToGradeItemDto[];
}
