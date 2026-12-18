export interface StudentLearningCourse {
  deliveryId: string;
  course: {
    id: string;
    title: string;
    description: string | null;
  };
  label: string;
  academicYear: string;
  totalLessons: number;
  completedLessons: number;
  subscriptionActive: boolean;
}

export interface StudentLearningLesson {
  id: string;
  title: string;
  position: number;
  completed: boolean;
}

export interface StudentLearningModule {
  id: string;
  title: string;
  position: number;
  lessons: StudentLearningLesson[];
}

export interface StudentLearningOutline {
  deliveryId: string;
  course: {
    id: string;
    title: string;
  };
  modules: StudentLearningModule[];
}

export interface StudentLearningProgress {
  deliveryId: string;
  totalLessons: number;
  completedLessons: number;
  modules: {
    moduleId: string;
    title: string;
    position: number;
    totalLessons: number;
    completedLessons: number;
  }[];
  assignments: {
    total: number;
    pending: number;
    submitted: number;
    graded: number;
  };
}

export interface StudentLearningLessonContentBlock {
  id: string;
  type: string;
  assetId?: string;
  content: Record<string, unknown>;
  columns?: [StudentLearningLessonContentBlock | null, StudentLearningLessonContentBlock | null];
}

export interface StudentLearningLessonAsset {
  id: string;
  type: string;
  title: string;
  mimeType: string | null;
}

export interface StudentLearningLessonContent {
  lessonId: string;
  title: string;
  blocks: StudentLearningLessonContentBlock[];
  assets: StudentLearningLessonAsset[];
}

export interface StudentLearningLessonAssetAccess {
  url: string;
  expiresAt: string;
  type: string;
  mimeType: string;
  viewer: {
    name: string;
    steamxId: string;
    schoolName: string;
    issuedAt: string;
  };
}

export interface StudentLearningLessonCompletion {
  lessonId: string;
  completed: boolean;
  completedAt: string;
}

export type StudentAssignmentSubmissionState = 'NOT_SUBMITTED' | 'SUBMITTED' | 'GRADED';

export type StudentAssignmentStatusFilter = 'ALL' | 'TO_DO' | 'SUBMITTED' | 'GRADED';

export interface StudentAssignmentListParams {
  page: number;
  limit: number;
  state?: 'NOT_SUBMITTED' | 'SUBMITTED' | 'GRADED';
  lessonId?: string;
  moduleId?: string;
}

export interface StudentAssignmentGrade {
  percent: number;
  level: string;
  letter: string;
}

export interface StudentAssignmentGradeRecord {
  assignmentId: string;
  title: string;
  dueAt: string | null;
  moduleId: string | null;
  lessonId: string | null;
  submittedAt: string;
  isLate: boolean;
  grade: StudentAssignmentGrade & {
    rubricLevels: string[] | null;
    feedback: string | null;
    gradedAt: string;
  };
}

export interface StudentAssignmentGrades {
  average: (StudentAssignmentGrade & { gradedCount: number }) | null;
  items: StudentAssignmentGradeRecord[];
}

export interface StudentAssignmentSummary {
  id: string;
  title: string;
  dueAt: string | null;
  moduleId: string | null;
  lessonId: string | null;
  allowResubmission: boolean;
  canSubmit: boolean;
  submissionState: StudentAssignmentSubmissionState;
  submittedAt: string | null;
  isLate: boolean;
  grade: StudentAssignmentGrade | null;
}

export interface StudentAssignmentItem {
  id: string;
  position: number;
  type: 'SINGLE_CHOICE' | 'TEXT' | 'FILE_UPLOAD';
  prompt: string;
  config: unknown;
  options: { id: string; position: number; text: string }[];
}

export interface StudentAssignmentSubmission {
  state: 'SUBMITTED' | 'GRADED';
  submittedAt: string;
  isLate: boolean;
  answers: {
    itemId: string;
    answerText: string | null;
    selectedOptionId: string | null;
  }[];
  files: {
    id: string;
    itemId: string;
    filename: string;
    mimeType: string;
    sizeBytes: number;
  }[];
  grade:
    | (StudentAssignmentGrade & {
        rubricLevels: string[] | null;
        feedback: string | null;
        gradedAt: string | null;
      })
    | null;
}

export interface StudentSubmissionAnswerPayload {
  itemId: string;
  selectedOptionId?: string;
  answerText?: string;
}

export interface StudentSubmissionFilePayload {
  pendingKey: string;
  filename: string;
}

export interface StudentSubmissionFileGroupPayload {
  itemId: string;
  files: StudentSubmissionFilePayload[];
}

export interface StudentSubmissionPayload {
  answers: StudentSubmissionAnswerPayload[];
  files?: StudentSubmissionFileGroupPayload[];
}

export interface StudentSubmissionUploadInstructions {
  pendingKey: string;
  url: string;
  method: 'PUT';
  headers: Record<string, string>;
  expiresAt: string;
}

export interface StudentSubmissionFileDownload {
  url: string;
  expiresAt: string;
}

export interface StudentAssignmentDetail {
  id: string;
  title: string;
  description: string | null;
  dueAt: string | null;
  moduleId: string | null;
  lessonId: string | null;
  allowResubmission: boolean;
  canSubmit: boolean;
  isLate: boolean;
  rubric: { name: string; description: string | null }[] | null;
  items: StudentAssignmentItem[];
  submission:
    | (StudentAssignmentSubmission & {
        answers: (StudentAssignmentSubmission['answers'][number] & {
          isCorrect: boolean | null;
        })[];
      })
    | null;
}
