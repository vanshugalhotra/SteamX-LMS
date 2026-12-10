import { ApiProperty } from '@nestjs/swagger';

export class AdminSummaryResponseDto {
  @ApiProperty({ type: Number, minimum: 0 })
  schoolsWithValidSubscription!: number;

  @ApiProperty({ type: Number, minimum: 0 })
  validSubscriptions!: number;

  @ApiProperty({ type: Number, minimum: 0 })
  activeTeachers!: number;

  @ApiProperty({ type: Number, minimum: 0 })
  activeStudents!: number;
}
