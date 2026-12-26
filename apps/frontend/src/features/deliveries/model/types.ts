export type DeliveryStatus = 'ACTIVE' | 'INACTIVE';

export interface Delivery {
  id: string;
  schoolId: string;
  course: {
    id: string;
    title: string;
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

export type ReleaseLessonAudience = 'TEACHER_ONLY' | 'STUDENT';
export type ModuleReleaseState = 'NONE' | 'PARTIAL' | 'ALL';

export interface ReleaseLesson {
  id: string;
  title: string;
  position: number;
  audience: ReleaseLessonAudience;
  released: boolean;
  releasedAt: string | null;
  releasable: boolean;
}

export interface ReleaseModule {
  id: string;
  title: string;
  position: number;
  releaseState: ModuleReleaseState;
  releasedCount: number;
  releasableLessonCount: number;
  lessons: ReleaseLesson[];
}

export interface ReleaseOutlineResponse {
  modules: ReleaseModule[];
}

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
