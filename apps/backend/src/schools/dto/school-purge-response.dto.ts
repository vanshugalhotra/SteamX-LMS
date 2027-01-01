/**
 * Rows deleted per table by a school purge. Keys are the database table names, as returned by
 * purge_school(), so the response stays readable next to the runbook and the SQL.
 */
import { ApiProperty } from '@nestjs/swagger';

export class SchoolPurgeResponseDto {
  @ApiProperty({ minimum: 0 })
  submission_files!: number;

  @ApiProperty({ minimum: 0 })
  submission_answers!: number;

  @ApiProperty({ minimum: 0 })
  submissions!: number;

  @ApiProperty({ minimum: 0 })
  assignment_item_options!: number;

  @ApiProperty({ minimum: 0 })
  assignment_items!: number;

  @ApiProperty({ minimum: 0 })
  assignments!: number;

  @ApiProperty({ minimum: 0 })
  lesson_completions!: number;

  @ApiProperty({ minimum: 0 })
  delivery_lesson_releases!: number;

  @ApiProperty({ minimum: 0 })
  delivery_lesson_teachings!: number;

  @ApiProperty({ minimum: 0 })
  delivery_enrollments!: number;

  @ApiProperty({ minimum: 0 })
  delivery_teachers!: number;

  @ApiProperty({ minimum: 0 })
  deliveries!: number;

  @ApiProperty({ minimum: 0 })
  subscriptions!: number;

  @ApiProperty({ minimum: 0 })
  student_profiles!: number;

  @ApiProperty({ minimum: 0 })
  teacher_profiles!: number;

  @ApiProperty({ minimum: 0 })
  users!: number;

  @ApiProperty({ minimum: 0 })
  class_sections!: number;

  @ApiProperty({ minimum: 0, description: 'Always 1 on success.' })
  schools!: number;
}
