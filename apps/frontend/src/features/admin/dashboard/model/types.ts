export interface AdminDashboardSummary {
  schoolsWithValidSubscription: number;
  validSubscriptions: number;
  activeTeachers: number;
  activeStudents: number;
}

export interface AttentionList<Item> {
  total: number;
  items: Item[];
}

export interface SubscriptionAttentionItem {
  schoolId: string;
  schoolName: string;
  courseId: string;
  courseTitle: string;
  subscriptionId: string;
  endDate: string;
}

export interface ExpiringSubscriptionItem extends SubscriptionAttentionItem {
  daysLeft: number;
}

export interface RecentlyExpiredSubscriptionItem extends SubscriptionAttentionItem {
  daysSinceExpiry: number;
}

export interface SetupIncompleteItem {
  schoolId: string;
  schoolName: string;
  courseId: string;
  courseTitle: string;
  subscriptionId: string;
  deliveryId: string | null;
  /** Null when there is no delivery. */
  deliveryLabel: string | null;
  /** False with NO_TEACHER: both are missing. */
  hasActiveStudents: boolean;
  reason: 'NO_DELIVERY' | 'NO_TEACHER' | 'NO_STUDENTS';
}

export interface ProblemAssetItem {
  assetId: string;
  title: string;
  type: string;
  reason: 'FAILED' | 'STUCK_PROCESSING';
  /** An earlier file is still served. */
  hasLiveFile: boolean;
  since: string;
}

export interface StorageCleanup {
  pending: number;
  oldestQueuedAt: string | null;
}

export interface AdminDashboardAttention {
  expiringSubscriptions: AttentionList<ExpiringSubscriptionItem>;
  recentlyExpired: AttentionList<RecentlyExpiredSubscriptionItem>;
  setupIncomplete: AttentionList<SetupIncompleteItem>;
  problemAssets: AttentionList<ProblemAssetItem>;
  storageCleanup: StorageCleanup;
}
