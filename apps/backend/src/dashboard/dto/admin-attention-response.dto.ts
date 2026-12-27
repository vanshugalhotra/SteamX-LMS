import { ApiProperty } from '@nestjs/swagger';
import { AssetType } from '../../generated/prisma/client.js';
import {
  PROBLEM_ASSET_REASONS,
  SETUP_INCOMPLETE_REASONS,
  type ProblemAssetReason,
  type SetupIncompleteReason,
} from '../dashboard.types.js';

export class ExpiringSubscriptionItemDto {
  @ApiProperty({ format: 'uuid' })
  schoolId!: string;

  @ApiProperty()
  schoolName!: string;

  @ApiProperty({ format: 'uuid' })
  courseId!: string;

  @ApiProperty()
  courseTitle!: string;

  @ApiProperty({ format: 'uuid' })
  subscriptionId!: string;

  @ApiProperty({ format: 'date' })
  endDate!: string;

  @ApiProperty({ minimum: 0 })
  daysLeft!: number;
}

export class RecentlyExpiredSubscriptionItemDto {
  @ApiProperty({ format: 'uuid' })
  schoolId!: string;

  @ApiProperty()
  schoolName!: string;

  @ApiProperty({ format: 'uuid' })
  courseId!: string;

  @ApiProperty()
  courseTitle!: string;

  @ApiProperty({ format: 'uuid' })
  subscriptionId!: string;

  @ApiProperty({ format: 'date' })
  endDate!: string;

  @ApiProperty({ minimum: 1 })
  daysSinceExpiry!: number;
}

export class SetupIncompleteItemDto {
  @ApiProperty({ format: 'uuid' })
  schoolId!: string;

  @ApiProperty()
  schoolName!: string;

  @ApiProperty({ format: 'uuid' })
  courseId!: string;

  @ApiProperty()
  courseTitle!: string;

  @ApiProperty({ format: 'uuid' })
  subscriptionId!: string;

  @ApiProperty({ format: 'uuid', nullable: true })
  deliveryId!: string | null;

  @ApiProperty({ type: String, nullable: true, description: 'Null when there is no delivery' })
  deliveryLabel!: string | null;

  @ApiProperty({
    description:
      'False with reason NO_TEACHER means both are missing. Always false for NO_DELIVERY.',
  })
  hasActiveStudents!: boolean;

  @ApiProperty({ enum: SETUP_INCOMPLETE_REASONS })
  reason!: SetupIncompleteReason;
}

export class ProblemAssetItemDto {
  @ApiProperty({ format: 'uuid' })
  assetId!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ enum: AssetType })
  type!: AssetType;

  @ApiProperty({ enum: PROBLEM_ASSET_REASONS })
  reason!: ProblemAssetReason;

  @ApiProperty({
    description: 'An earlier file is still served while the latest one has a problem',
  })
  hasLiveFile!: boolean;

  @ApiProperty({ format: 'date-time' })
  since!: string;
}

export class ExpiringSubscriptionsDto {
  @ApiProperty({ minimum: 0 })
  total!: number;

  @ApiProperty({ type: [ExpiringSubscriptionItemDto] })
  items!: ExpiringSubscriptionItemDto[];
}

export class RecentlyExpiredDto {
  @ApiProperty({ minimum: 0 })
  total!: number;

  @ApiProperty({ type: [RecentlyExpiredSubscriptionItemDto] })
  items!: RecentlyExpiredSubscriptionItemDto[];
}

export class SetupIncompleteDto {
  @ApiProperty({ minimum: 0 })
  total!: number;

  @ApiProperty({ type: [SetupIncompleteItemDto] })
  items!: SetupIncompleteItemDto[];
}

export class ProblemAssetsDto {
  @ApiProperty({ minimum: 0 })
  total!: number;

  @ApiProperty({ type: [ProblemAssetItemDto] })
  items!: ProblemAssetItemDto[];
}

export class StorageCleanupDto {
  @ApiProperty({ minimum: 0 })
  pending!: number;

  @ApiProperty({ format: 'date-time', nullable: true })
  oldestQueuedAt!: string | null;
}

export class AdminAttentionResponseDto {
  @ApiProperty({ type: ExpiringSubscriptionsDto })
  expiringSubscriptions!: ExpiringSubscriptionsDto;

  @ApiProperty({ type: RecentlyExpiredDto })
  recentlyExpired!: RecentlyExpiredDto;

  @ApiProperty({ type: SetupIncompleteDto })
  setupIncomplete!: SetupIncompleteDto;

  @ApiProperty({ type: ProblemAssetsDto })
  problemAssets!: ProblemAssetsDto;

  @ApiProperty({ type: StorageCleanupDto })
  storageCleanup!: StorageCleanupDto;
}
