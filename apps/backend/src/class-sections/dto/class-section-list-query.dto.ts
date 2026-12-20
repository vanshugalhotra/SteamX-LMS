/**
 * Validates paging and optional school or name filters for the list route.
 */
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto.js';
import { SearchQuery } from '../../common/query/list-query.decorators.js';

export class ClassSectionListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  schoolId?: string;

  @SearchQuery('class or section name')
  q?: string;
}
