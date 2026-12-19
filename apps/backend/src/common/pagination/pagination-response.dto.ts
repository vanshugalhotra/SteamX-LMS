import { ApiProperty } from '@nestjs/swagger';
import { MAX_PAGE_LIMIT } from './pagination-query.dto.js';

export abstract class PaginationResponseDto<T> {
  abstract items: T[];

  @ApiProperty({ minimum: 1 })
  page!: number;

  @ApiProperty({ minimum: 1, maximum: MAX_PAGE_LIMIT })
  limit!: number;

  @ApiProperty({ minimum: 0 })
  total!: number;
}
