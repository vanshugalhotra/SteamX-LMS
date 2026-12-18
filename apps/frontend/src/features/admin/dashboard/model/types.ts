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
  reason: 'NO_DELIVERY' | 'NO_TEACHER' | 'NO_STUDENTS';
}

export interface DeliveryCapReachedItem {
  schoolId: string;
  schoolName: string;
  courseId: string;
  courseTitle: string;
  subscriptionId: string;
  activeDeliveries: number;
  maxDeliveries: number;
}

export interface ProblemAssetItem {
  assetId: string;
  title: string;
  type: string;
  reason: 'FAILED' | 'STUCK_PROCESSING';
  since: string;
}

export interface AdminDashboardAttention {
  expiringSubscriptions: AttentionList<ExpiringSubscriptionItem>;
  recentlyExpired: AttentionList<RecentlyExpiredSubscriptionItem>;
  setupIncomplete: AttentionList<SetupIncompleteItem>;
  deliveryCapReached: AttentionList<DeliveryCapReachedItem>;
  problemAssets: AttentionList<ProblemAssetItem>;
  storageCleanup: {
    pending: number;
    oldestQueuedAt: string | null;
  };
}
