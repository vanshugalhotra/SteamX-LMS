import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsUUID, Matches } from 'class-validator';
import { DeliveryStatus } from '../../generated/prisma/client.js';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto.js';
import {
  SearchQuery,
  SortOrderQuery,
  SortQuery,
} from '../../common/query/list-query.decorators.js';
import type { SortOrder } from '../../common/query/sort.js';

export const DELIVERY_SORT_KEYS = ['created', 'course', 'label', 'year'] as const;
export type DeliverySortKey = (typeof DELIVERY_SORT_KEYS)[number];

export class DeliveryListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  schoolId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  courseId?: string;

  @ApiPropertyOptional({ example: '2026-27', pattern: '^\\d{4}-\\d{2}$' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}$/)
  academicYear?: string;

  @ApiPropertyOptional({ enum: DeliveryStatus })
  @IsOptional()
  @IsEnum(DeliveryStatus)
  status?: DeliveryStatus;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Deliveries this teacher is currently assigned to',
  })
  @IsOptional()
  @IsUUID()
  teacherId?: string;

  @SearchQuery('label, academic year, course title, school name or school code')
  q?: string;

  @SortQuery(DELIVERY_SORT_KEYS, 'created')
  sort: DeliverySortKey = 'created';

  @SortOrderQuery()
  order?: SortOrder;
}
