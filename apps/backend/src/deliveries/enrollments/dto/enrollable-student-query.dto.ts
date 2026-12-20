import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto.js';
import { SearchQuery } from '../../../common/query/list-query.decorators.js';

/** Omit q to page through every enrollable student; pass it or a class section to narrow the list. */
export class EnrollableStudentQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: "Student's current class section" })
  @IsOptional()
  @IsUUID()
  classSectionId?: string;

  @SearchQuery('name or SteamX ID')
  q?: string;
}
