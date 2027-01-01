import type { CourseThumbnail } from '@/components/course/course-thumbnails';
import type { Paginated } from '@/lib/pagination';

export type DeliveryStatus = 'ACTIVE' | 'INACTIVE';

export interface Delivery {
  id: string;
  schoolId: string;
  schoolName: string;
  course: {
    id: string;
    title: string;
    thumbnail: CourseThumbnail;
  };
  label: string;
  academicYear: string;
  status: DeliveryStatus;
  displayName: string;
  subscriptionActive: boolean;
  /** Teachers assigned now whose account is active, longest assigned first. */
  activeTeachers: { id: string; name: string }[];
  activeStudentCount: number;
  createdAt: string;
  updatedAt: string;
}

/** An active student of the delivery's school who is not enrolled in it now. */
export interface EnrollableStudent {
  id: string;
  name: string;
  steamxId: string;
  classSection: { id: string; className: string; sectionName: string };
  /** How an earlier enrollment in this delivery ended, if there was one. */
  previousEnrollment: 'REMOVED' | 'COMPLETED' | null;
}

export interface EnrollableStudentListParams {
  deliveryId: string;
  page: number;
  limit: number;
  q?: string;
  classSectionId?: string;
}

export interface DeliveryListParams {
  page: number;
  limit: number;
  q?: string;
  schoolId?: string;
  courseId?: string;
  /** Deliveries this teacher is assigned to. */
  teacherId?: string;
  academicYear?: string;
  status?: DeliveryStatus;
  sort?: DeliverySort;
}

export type DeliverySort = 'created' | 'course' | 'label' | 'year';

type ReleaseLessonAudience = 'TEACHER_ONLY' | 'STUDENT';
export type ModuleReleaseState = 'NONE' | 'PARTIAL' | 'ALL';

export interface ReleaseLesson {
  id: string;
  title: string;
  position: number;
  audience: ReleaseLessonAudience;
  released: boolean;
  releasedAt: string | null;
  releasable: boolean;
  /** When a teacher marked it as taught to the class. Says nothing about each student. */
  taughtAt: string | null;
}

export interface ReleaseModule {
  id: string;
  title: string;
  position: number;
  releaseState: ModuleReleaseState;
  releasedCount: number;
  releasableLessonCount: number;
  /** Of all `lessons`, also the teacher-only ones. */
  taughtCount: number;
  lessons: ReleaseLesson[];
}

export interface ReleaseOutlineResponse {
  modules: ReleaseModule[];
}

export type StudentProgressSort = 'name' | 'completion';

export interface StudentProgressListParams {
  deliveryId: string;
  page: number;
  limit: number;
  q?: string;
  sort?: StudentProgressSort;
}

/**
 * An active student of the delivery. Counts cover released lessons, and assignments the student can
 * see or has a grade for.
 */
export interface StudentProgress {
  id: string;
  name: string;
  steamxId: string;
  classSection: { className: string; sectionName: string };
  /** Still has the password an admin or teacher gave them. */
  mustChangePassword: boolean;
  lessonsCompleted: number;
  lessonsTotal: number;
  assignments: { notSubmitted: number; submitted: number; graded: number };
  averageGradePercent: number | null;
  averageGradeLevel: string | null;
}

export interface StudentLessonProgress {
  moduleTitle: string;
  lessonTitle: string;
  completed: boolean;
  completedAt: string | null;
}

export interface StudentAssignmentProgress {
  id: string;
  title: string;
  dueAt: string | null;
  /** Null when nothing was submitted. */
  submissionId: string | null;
  status: 'NOT_SUBMITTED' | 'SUBMITTED' | 'GRADED';
  /** Also true for work that was not submitted and is past its due date. */
  isLate: boolean;
  isOverdue: boolean;
  submittedAt: string | null;
  gradePercent: number | null;
  level: string | null;
  letter: string | null;
  feedback: string | null;
  /** False for a quiz score before the due date, which the student must not see yet. */
  gradeOpenToStudent: boolean;
}

export interface Grade {
  percent: number;
  level: string;
  letter: string;
}

export interface StudentProgressDetail {
  id: string;
  name: string;
  steamxId: string;
  classSection: { className: string; sectionName: string };
  /** Average of the grades the student may see now. */
  openGradeAverage: Grade | null;
  /** In module and lesson order. */
  lessons: StudentLessonProgress[];
  assignments: StudentAssignmentProgress[];
}

export interface DeliveryGradesAssignment {
  id: string;
  title: string;
  dueAt: string | null;
  average: Grade | null;
}

export interface DeliveryGradesCell {
  assignmentId: string;
  state: 'NOT_SUBMITTED' | 'SUBMITTED' | 'GRADED';
  isLate: boolean;
  /** Not submitted and past the due date. */
  isMissing: boolean;
  grade: Grade | null;
}

export interface DeliveryGradesStudent {
  id: string;
  name: string;
  steamxId: string;
  classSection: { className: string; sectionName: string };
  average: Grade | null;
  gradedCount: number;
  missingCount: number;
  /** Leaves out assignments that do not count for this student. */
  cells: DeliveryGradesCell[];
}

export interface DeliveryGradesPage extends Paginated<DeliveryGradesStudent> {
  assignments: DeliveryGradesAssignment[];
  /** Average of the student averages, over all pages. */
  classAverage: Grade | null;
}

export type DeliveryGrades = Pick<DeliveryGradesPage, 'assignments' | 'classAverage'> & {
  students: DeliveryGradesStudent[];
};

export interface LessonReleaseResponse {
  lessonId: string;
  released: boolean;
  releasedAt: string;
}

export interface ModuleReleaseResponse {
  moduleId: string;
  newlyReleased: number;
  alreadyReleased: number;
  skippedNotReleasable: number;
}

export type DeliveryEnrollmentStatus = 'ACTIVE' | 'REMOVED' | 'COMPLETED';

export interface DeliveryEnrollment {
  id: string;
  studentId: string;
  name: string;
  steamxId: string;
  classSection: { id: string; className: string; sectionName: string };
  status: DeliveryEnrollmentStatus;
  enrolledAt: string;
  enrolledBy: { id: string; name: string } | null;
  endedAt: string | null;
  endedBy: { id: string; name: string } | null;
}

export interface DeliveryEnrollmentListParams {
  deliveryId: string;
  page: number;
  limit: number;
  q?: string;
  status?: DeliveryEnrollmentStatus;
}

export interface EnrollDeliveryStudentsPayload {
  studentIds: string[];
}

export interface EnrollmentCounts {
  enrolled: number;
  reactivated: number;
  alreadyEnrolled: number;
}
