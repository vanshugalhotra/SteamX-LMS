import { ApiProperty } from '@nestjs/swagger';
import { PaginationResponseDto } from '../../../common/pagination/pagination-response.dto.js';
import { DeliveryEnrollmentClassSectionDto } from './delivery-enrollment-response.dto.js';

/** Picker row: exactly these four fields, matching enrollableStudentSelect. */
export class EnrollableStudentResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  steamxId!: string;

  @ApiProperty({ type: DeliveryEnrollmentClassSectionDto })
  classSection!: DeliveryEnrollmentClassSectionDto;
}

export class EnrollableStudentListResponseDto extends PaginationResponseDto<EnrollableStudentResponseDto> {
  @ApiProperty({ type: [EnrollableStudentResponseDto] })
  items!: EnrollableStudentResponseDto[];
}
