import { ApiProperty } from '@nestjs/swagger';
import { EnrollmentStatus } from '../../../generated/prisma/client.js';
import { PaginationResponseDto } from '../../../common/pagination/pagination-response.dto.js';
import { DeliveryEnrollmentClassSectionDto } from './delivery-enrollment-response.dto.js';

/** Picker row: enrollableStudentSelect plus the earlier enrollment. Add no other student data here. */
export class EnrollableStudentResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  steamxId!: string;

  @ApiProperty({ type: DeliveryEnrollmentClassSectionDto })
  classSection!: DeliveryEnrollmentClassSectionDto;

  @ApiProperty({
    enum: [EnrollmentStatus.REMOVED, EnrollmentStatus.COMPLETED],
    nullable: true,
    description: 'Earlier enrollment in this delivery, which enrolling reactivates; null if none.',
  })
  previousEnrollment!: EnrollmentStatus | null;
}

export class EnrollableStudentListResponseDto extends PaginationResponseDto<EnrollableStudentResponseDto> {
  @ApiProperty({ type: [EnrollableStudentResponseDto] })
  items!: EnrollableStudentResponseDto[];
}
