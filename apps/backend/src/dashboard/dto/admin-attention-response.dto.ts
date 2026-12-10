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

  @ApiProperty({ enum: SETUP_INCOMPLETE_REASONS })
  reason!: SetupIncompleteReason;
}

export class DeliveryCapReachedItemDto {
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

  @ApiProperty({ minimum: 0 })
  activeDeliveries!: number;

  @ApiProperty({ minimum: 1 })
  maxDeliveries!: number;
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

export class DeliveryCapReachedDto {
  @ApiProperty({ minimum: 0 })
  total!: number;

  @ApiProperty({ type: [DeliveryCapReachedItemDto] })
  items!: DeliveryCapReachedItemDto[];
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

  @ApiProperty({ type: DeliveryCapReachedDto })
  deliveryCapReached!: DeliveryCapReachedDto;

  @ApiProperty({ type: ProblemAssetsDto })
  problemAssets!: ProblemAssetsDto;

  @ApiProperty({ type: StorageCleanupDto })
  storageCleanup!: StorageCleanupDto;
}
