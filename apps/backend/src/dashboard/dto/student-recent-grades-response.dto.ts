import { ApiProperty } from '@nestjs/swagger';
import { GRADE_LEVELS, type LevelCode } from '../../grading/grade-scale.js';

export class StudentRecentGradeItemDto {
  @ApiProperty({ format: 'uuid' })
  submissionId!: string;

  @ApiProperty({ format: 'uuid' })
  assignmentId!: string;

  @ApiProperty()
  assignmentTitle!: string;

  @ApiProperty({ format: 'uuid' })
  deliveryId!: string;

  @ApiProperty()
  courseTitle!: string;

  @ApiProperty({ minimum: 0, maximum: 100 })
  gradePercent!: number;

  @ApiProperty({ enum: GRADE_LEVELS.map(({ code }) => code) })
  level!: LevelCode;

  @ApiProperty({ example: 'A-' })
  letter!: string;

  @ApiProperty({ nullable: true })
  feedbackPreview!: string | null;

  @ApiProperty({ format: 'date-time' })
  gradedAt!: string;

  @ApiProperty()
  isAutoGraded!: boolean;
}

export class StudentRecentGradesResponseDto {
  @ApiProperty({ type: StudentRecentGradeItemDto, isArray: true })
  items!: StudentRecentGradeItemDto[];
}
