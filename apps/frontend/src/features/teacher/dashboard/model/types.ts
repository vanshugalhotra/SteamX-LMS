export interface TeacherDashboardDelivery {
  deliveryId: string;
  label: string;
  academicYear: string;
  courseId: string;
  courseTitle: string;
  schoolId: string;
  schoolName: string;
  enrolledStudents: number;
  averageProgressPercent: number;
  ungradedSubmissions: number;
  releasedLessons: number;
  totalLessons: number;
  releaseNudge: 'NOTHING_RELEASED' | 'RUNNING_OUT' | null;
  subscriptionActive: boolean;
  subscriptionEndsOn: string | null;
}

/** The submissions of one assignment that wait for a grade. */
export interface TeacherToGradeAssignment {
  assignmentId: string;
  assignmentTitle: string;
  deliveryId: string;
  deliveryLabel: string;
  courseTitle: string;
  waitingCount: number;
  oldestSubmittedAt: string;
}

export interface TeacherToGradeResponse {
  /** Submissions, not assignments. */
  total: number;
  /** Longest waiting first, at most 10. */
  assignments: TeacherToGradeAssignment[];
}

export interface TeacherAssignmentItem {
  assignmentId: string;
  title: string;
  deliveryId: string;
  deliveryLabel: string;
  courseTitle: string;
  dueAt: string;
  submittedCount: number;
  enrolledCount: number;
}

export interface TeacherDraftItem {
  assignmentId: string;
  title: string;
  deliveryId: string;
  deliveryLabel: string;
  courseTitle: string;
  createdAt: string;
}

export interface TeacherAssignmentList {
  total: number;
  items: TeacherAssignmentItem[];
}

export interface TeacherDraftList {
  total: number;
  items: TeacherDraftItem[];
}

export interface TeacherAssignmentsResponse {
  dueSoon: TeacherAssignmentList;
  overdue: TeacherAssignmentList;
  drafts: TeacherDraftList;
}

export interface TeacherStudentAttentionItem {
  studentId: string;
  studentName: string;
  deliveryId: string;
  deliveryLabel: string;
  courseTitle: string;
  reason: 'INACTIVE' | 'OVERDUE_NOT_SUBMITTED';
  /** Set when the student is inactive: the last completed lesson, or the enrollment date. */
  lastActivityAt: string | null;
  overdueCount: number | null;
}

export interface TeacherStudentsAttentionResponse {
  total: number;
  items: TeacherStudentAttentionItem[];
}
