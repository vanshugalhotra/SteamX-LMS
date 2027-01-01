import { ApiProperty } from '@nestjs/swagger';
import { GRADE_LEVELS, type LevelCode } from '../../grading/grade-scale.js';

/** A percentage with its level and letter from the shared grade scale. */
export class ProgressGradeDto {
  @ApiProperty({ minimum: 0, maximum: 100 })
  percent!: number;

  @ApiProperty({ enum: GRADE_LEVELS.map(({ code }) => code) })
  level!: LevelCode;

  @ApiProperty({ enum: GRADE_LEVELS.map(({ letter }) => letter) })
  letter!: string;
}
