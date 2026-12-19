export const LEARNING_ENDPOINTS = {
  courses: '/learning/courses',
  deliveryOutline: (deliveryId: string) => `/learning/deliveries/${deliveryId}/outline`,
  deliveryProgress: (deliveryId: string) => `/learning/deliveries/${deliveryId}/progress`,
  deliveryGrades: (deliveryId: string) => `/learning/deliveries/${deliveryId}/grades`,
  lessonContent: (deliveryId: string, lessonId: string) =>
    `/learning/deliveries/${deliveryId}/lessons/${lessonId}/content`,
  lessonCompletion: (deliveryId: string, lessonId: string) =>
    `/learning/deliveries/${deliveryId}/lessons/${lessonId}/completion`,
  lessonAssetAccess: (deliveryId: string, lessonId: string, assetId: string) =>
    `/learning/deliveries/${deliveryId}/lessons/${lessonId}/assets/${assetId}/access`,
  deliveryAssignments: (deliveryId: string) => `/learning/deliveries/${deliveryId}/assignments`,
  deliveryAssignmentDetail: (deliveryId: string, assignmentId: string) =>
    `/learning/deliveries/${deliveryId}/assignments/${assignmentId}`,
  deliveryAssignmentSubmission: (deliveryId: string, assignmentId: string) =>
    `/learning/deliveries/${deliveryId}/assignments/${assignmentId}/submission`,
  deliveryAssignmentSubmissionUpload: (deliveryId: string, assignmentId: string, itemId: string) =>
    `/learning/deliveries/${deliveryId}/assignments/${assignmentId}/items/${itemId}/submission-files`,
  deliveryAssignmentSubmissionFileDownload: (
    deliveryId: string,
    assignmentId: string,
    fileId: string,
  ) =>
    `/learning/deliveries/${deliveryId}/assignments/${assignmentId}/submission/files/${fileId}/download`,
} as const;

export const STUDENT_DASHBOARD_ENDPOINTS = {
  courses: '/dashboard/student/courses',
  assignments: '/dashboard/student/assignments',
  recentGrades: '/dashboard/student/recent-grades',
} as const;
