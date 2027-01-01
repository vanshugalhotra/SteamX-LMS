import { ApiProperty } from '@nestjs/swagger';
import { PaginationResponseDto } from '../../common/pagination/pagination-response.dto.js';
import { GRADE_LEVELS, type LevelCode } from '../../grading/grade-scale.js';
import { ProgressGradeDto } from './progress-grade.dto.js';

export class ProgressClassSectionDto {
  @ApiProperty()
  className!: string;

  @ApiProperty()
  sectionName!: string;
}

export class ProgressAssignmentCountsDto {
  @ApiProperty({ minimum: 0 })
  notSubmitted!: number;

  @ApiProperty({ minimum: 0 })
  submitted!: number;

  @ApiProperty({ minimum: 0 })
  graded!: number;
}

export class ProgressStudentSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  steamxId!: string;

  @ApiProperty({ type: ProgressClassSectionDto })
  classSection!: ProgressClassSectionDto;

  @ApiProperty({
    description:
      'The student still has a temporary password: a first one, or one from a password reset.',
  })
  mustChangePassword!: boolean;

  @ApiProperty({ minimum: 0 })
  lessonsCompleted!: number;

  @ApiProperty({ minimum: 0 })
  lessonsTotal!: number;

  @ApiProperty({ type: ProgressAssignmentCountsDto })
  assignments!: ProgressAssignmentCountsDto;

  @ApiProperty({ minimum: 0, maximum: 100, nullable: true })
  averageGradePercent!: number | null;

  @ApiProperty({ nullable: true, enum: GRADE_LEVELS.map(({ code }) => code) })
  averageGradeLevel!: LevelCode | null;
}

export class ProgressStudentListResponseDto extends PaginationResponseDto<ProgressStudentSummaryDto> {
  @ApiProperty({ type: [ProgressStudentSummaryDto] })
  items!: ProgressStudentSummaryDto[];
}

export class ProgressLessonDto {
  @ApiProperty()
  moduleTitle!: string;

  @ApiProperty()
  lessonTitle!: string;

  @ApiProperty()
  completed!: boolean;

  @ApiProperty({ format: 'date-time', nullable: true })
  completedAt!: string | null;
}

export class ProgressAssignmentDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ format: 'date-time', nullable: true })
  dueAt!: string | null;

  @ApiProperty({
    format: 'uuid',
    nullable: true,
    description: 'Opens the work in the submission review routes. Null when nothing was submitted.',
  })
  submissionId!: string | null;

  @ApiProperty({ enum: ['NOT_SUBMITTED', 'SUBMITTED', 'GRADED'] })
  status!: 'NOT_SUBMITTED' | 'SUBMITTED' | 'GRADED';

  @ApiProperty({
    description:
      'Submitted work: submitted after the due date snapshot. Not submitted: true when the due date has passed, the same as isOverdue.',
  })
  isLate!: boolean;

  @ApiProperty({ description: 'True only when nothing was submitted and the due date has passed.' })
  isOverdue!: boolean;

  @ApiProperty({ format: 'date-time', nullable: true })
  submittedAt!: string | null;

  @ApiProperty({ minimum: 0, maximum: 100, nullable: true })
  gradePercent!: number | null;

  @ApiProperty({ nullable: true, enum: GRADE_LEVELS.map(({ code }) => code) })
  level!: LevelCode | null;

  @ApiProperty({ nullable: true, enum: GRADE_LEVELS.map(({ letter }) => letter) })
  letter!: string | null;

  @ApiProperty({ type: String, nullable: true })
  feedback!: string | null;

  @ApiProperty({
    description:
      'False without a grade, and for a multiple-choice score before the due date. Leave such a score out of anything handed to the student.',
  })
  gradeOpenToStudent!: boolean;
}

export class ProgressStudentDetailDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  steamxId!: string;

  @ApiProperty({ type: ProgressClassSectionDto })
  classSection!: ProgressClassSectionDto;

  @ApiProperty({
    type: ProgressGradeDto,
    nullable: true,
    description: 'Average of the grades the student may see now.',
  })
  openGradeAverage!: ProgressGradeDto | null;

  @ApiProperty({ type: [ProgressLessonDto] })
  lessons!: ProgressLessonDto[];

  @ApiProperty({ type: [ProgressAssignmentDto] })
  assignments!: ProgressAssignmentDto[];
}
