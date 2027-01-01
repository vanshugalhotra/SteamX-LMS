import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto.js';

export class DeliveryGradesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: "Student's current class section. It also limits the averages.",
  })
  @IsOptional()
  @IsUUID()
  classSectionId?: string;
}
