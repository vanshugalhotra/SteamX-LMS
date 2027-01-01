import { ApiProperty } from '@nestjs/swagger';
import {
  STUDENT_SUBMISSION_STATE,
  type StudentSubmissionState,
} from '../../../assignments/assignment-student-rules.js';
import { PaginationResponseDto } from '../../../common/pagination/pagination-response.dto.js';
import { ProgressGradeDto } from '../../dto/progress-grade.dto.js';
import { ProgressClassSectionDto } from '../../dto/progress-response.dto.js';

export class DeliveryGradesAssignmentDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  dueAt!: string | null;

  @ApiProperty({ type: ProgressGradeDto, nullable: true })
  average!: ProgressGradeDto | null;
}

export class DeliveryGradesCellDto {
  @ApiProperty({ format: 'uuid' })
  assignmentId!: string;

  @ApiProperty({ enum: STUDENT_SUBMISSION_STATE })
  state!: StudentSubmissionState;

  @ApiProperty({ description: 'Submitted after the due date. False when nothing was submitted.' })
  isLate!: boolean;

  @ApiProperty({ description: 'Nothing was submitted and the due date has passed.' })
  isMissing!: boolean;

  @ApiProperty({ type: ProgressGradeDto, nullable: true })
  grade!: ProgressGradeDto | null;
}

export class DeliveryGradesStudentDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  steamxId!: string;

  @ApiProperty({ type: ProgressClassSectionDto })
  classSection!: ProgressClassSectionDto;

  @ApiProperty({ type: ProgressGradeDto, nullable: true, description: 'Graded work only.' })
  average!: ProgressGradeDto | null;

  @ApiProperty({ minimum: 0 })
  gradedCount!: number;

  @ApiProperty({ minimum: 0 })
  missingCount!: number;

  @ApiProperty({
    type: [DeliveryGradesCellDto],
    description: 'In `assignments` order, without those that do not count for this student.',
  })
  cells!: DeliveryGradesCellDto[];
}

export class DeliveryGradesResponseDto extends PaginationResponseDto<DeliveryGradesStudentDto> {
  @ApiProperty({ type: [DeliveryGradesStudentDto] })
  override items!: DeliveryGradesStudentDto[];

  @ApiProperty({
    type: [DeliveryGradesAssignmentDto],
    description: 'Every counted assignment by due date; averages cover all pages.',
  })
  assignments!: DeliveryGradesAssignmentDto[];

  @ApiProperty({
    type: ProgressGradeDto,
    nullable: true,
    description: 'Average of the student averages, over all pages.',
  })
  classAverage!: ProgressGradeDto | null;
}
