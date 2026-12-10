import { ApiProperty } from '@nestjs/swagger';

export class TeacherAssignmentItemDto {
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

  @ApiProperty({ minimum: 0 })
  submittedCount!: number;

  @ApiProperty({ minimum: 0 })
  enrolledCount!: number;
}

export class TeacherDraftItemDto {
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
  createdAt!: string;
}

export class TeacherAssignmentListDto {
  @ApiProperty({ minimum: 0 })
  total!: number;

  @ApiProperty({ type: TeacherAssignmentItemDto, isArray: true })
  items!: TeacherAssignmentItemDto[];
}

export class TeacherDraftListDto {
  @ApiProperty({ minimum: 0 })
  total!: number;

  @ApiProperty({ type: TeacherDraftItemDto, isArray: true })
  items!: TeacherDraftItemDto[];
}

export class TeacherAssignmentsResponseDto {
  @ApiProperty({ type: TeacherAssignmentListDto })
  dueSoon!: TeacherAssignmentListDto;

  @ApiProperty({ type: TeacherAssignmentListDto })
  overdue!: TeacherAssignmentListDto;

  @ApiProperty({ type: TeacherDraftListDto })
  drafts!: TeacherDraftListDto;
}
