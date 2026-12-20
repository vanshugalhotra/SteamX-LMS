import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsIn, IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto.js';
import {
  SearchQuery,
  SortOrderQuery,
  SortQuery,
} from '../../common/query/list-query.decorators.js';
import type { SortOrder } from '../../common/query/sort.js';
import { USER_ROLE_KEY } from '../../auth/permissions.js';
import { UserStatus } from '../../generated/prisma/client.js';

const USER_ROLE_KEYS = Object.values(USER_ROLE_KEY);
export const USER_SORT_KEYS = ['name', 'steamxId', 'created'] as const;
export type UserSortKey = (typeof USER_SORT_KEYS)[number];

export class UserListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  schoolId?: string;

  @ApiPropertyOptional({ enum: USER_ROLE_KEYS })
  @IsOptional()
  @IsIn(USER_ROLE_KEYS)
  role?: (typeof USER_ROLE_KEYS)[number];

  @ApiPropertyOptional({ enum: UserStatus })
  @IsOptional()
  @IsEnum(UserStatus)
  status?: UserStatus;

  @ApiPropertyOptional({ format: 'uuid', description: "Student's current class section" })
  @IsOptional()
  @IsUUID()
  classSectionId?: string;

  @SearchQuery('name, SteamX ID or email')
  q?: string;

  @SortQuery(USER_SORT_KEYS, 'name')
  sort: UserSortKey = 'name';

  @SortOrderQuery()
  order?: SortOrder;
}
