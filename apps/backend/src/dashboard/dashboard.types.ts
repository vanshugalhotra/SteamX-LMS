export type AdminSummary = {
  schoolsWithValidSubscription: number;
  validSubscriptions: number;
  activeTeachers: number;
  activeStudents: number;
};

export type ExpiringSubscriptionRow = {
  schoolId: string;
  schoolName: string;
  courseId: string;
  courseTitle: string;
  subscriptionId: string;
  endDate: string;
  daysLeft: number;
};

export type RecentlyExpiredSubscriptionRow = {
  schoolId: string;
  schoolName: string;
  courseId: string;
  courseTitle: string;
  subscriptionId: string;
  endDate: string;
  daysSinceExpiry: number;
};

export type SetupIncompleteRow = {
  schoolId: string;
  schoolName: string;
  courseId: string;
  courseTitle: string;
  subscriptionId: string;
  deliveryId: string | null;
  reason: 'NO_DELIVERY' | 'NO_TEACHER' | 'NO_STUDENTS';
};

export type DeliveryCapReachedRow = {
  schoolId: string;
  schoolName: string;
  courseId: string;
  courseTitle: string;
  subscriptionId: string;
  activeDeliveries: number;
  maxDeliveries: number;
};

export type ProblemAssetRow = {
  assetId: string;
  title: string;
  type: string;
  reason: 'FAILED' | 'STUCK_PROCESSING';
  since: string;
};

export type AttentionList<Row> = {
  total: number;
  items: Row[];
};
