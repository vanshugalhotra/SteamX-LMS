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

export interface TeacherToGradeItem {
  submissionId: string;
  assignmentId: string;
  assignmentTitle: string;
  deliveryId: string;
  deliveryLabel: string;
  courseTitle: string;
  studentId: string;
  studentName: string;
  submittedAt: string;
  isLate: boolean;
}

export interface TeacherToGradeResponse {
  total: number;
  items: TeacherToGradeItem[];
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
  lastActivityAt: string | null;
  overdueCount: number | null;
}

export interface TeacherStudentsAttentionResponse {
  total: number;
  items: TeacherStudentAttentionItem[];
}
