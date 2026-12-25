import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto.js';
import {
  SearchQuery,
  SortOrderQuery,
  SortQuery,
} from '../../common/query/list-query.decorators.js';
import type { SortOrder } from '../../common/query/sort.js';
import { AssetFileStatus, AssetType, ContentStatus } from '../../generated/prisma/client.js';

const ASSET_LIBRARY_STATUSES = [ContentStatus.ACTIVE, ContentStatus.ARCHIVED] as const;
export const ASSET_SORT_KEYS = ['created', 'title', 'updated'] as const;
export type AssetSortKey = (typeof ASSET_SORT_KEYS)[number];

export class AssetListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: AssetType })
  @IsOptional()
  @IsEnum(AssetType)
  type?: AssetType;

  @ApiPropertyOptional({ enum: ASSET_LIBRARY_STATUSES, default: ContentStatus.ACTIVE })
  @IsOptional()
  @IsIn(ASSET_LIBRARY_STATUSES)
  status: ContentStatus = ContentStatus.ACTIVE;

  @ApiPropertyOptional({
    enum: AssetFileStatus,
    description:
      'Matches assets that have at least one file in this status. An asset with a READY file and a failed replacement appears under FAILED: `file` shows the READY file and `replacement` the failed one.',
  })
  @IsOptional()
  @IsEnum(AssetFileStatus)
  fileStatus?: AssetFileStatus;

  @SearchQuery('asset title')
  q?: string;

  @SortQuery(ASSET_SORT_KEYS, 'created')
  sort: AssetSortKey = 'created';

  @SortOrderQuery()
  order?: SortOrder;
}
