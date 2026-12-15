import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Trim } from '../../../common/decorators/trim.decorator.js';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto.js';

/** Omit search to page through every enrollable student; pass it to narrow the list. */
export class EnrollableStudentQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ minLength: 2, maxLength: 100, description: 'Matches name or SteamX ID.' })
  @Trim()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  search?: string;
}
