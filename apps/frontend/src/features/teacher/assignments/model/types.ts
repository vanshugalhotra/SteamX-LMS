import type {
  AssignmentBlueprintItem,
  AssignmentRubricCategory,
} from '@/features/assignments/model/types';

export type DeliveryAssignmentStatus = 'DRAFT' | 'UNPUBLISHED' | 'PUBLISHED';
export type DeliveryAssignmentStatusFilter = 'ALL' | DeliveryAssignmentStatus;
export type DeliveryAssignmentItemType = 'SINGLE_CHOICE' | 'TEXT' | 'FILE_UPLOAD';

export interface DeliveryAssignmentListParams {
  page: number;
  limit: number;
  status?: DeliveryAssignmentStatus;
}

export interface DeliveryAssignmentOption {
  id: string;
  position: number;
  text: string;
  /** Missing for copies of a template. */
  isCorrect?: boolean;
}

export interface DeliveryAssignmentItem {
  id: string;
  position: number;
  type: DeliveryAssignmentItemType;
  prompt: string;
  config: unknown;
  options: DeliveryAssignmentOption[];
}

export interface DeliveryAssignmentRubricItem {
  name: string;
  description?: string | null;
}

export interface DeliveryAssignmentSummary {
  id: string;
  title: string;
  status: DeliveryAssignmentStatus;
  dueAt: string | null;
  moduleId: string | null;
  lessonId: string | null;
  allowResubmission: boolean;
  hasRubric: boolean;
  itemCount: number;
  submissionCount: number;
  gradedCount: number;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryAssignmentDetail extends DeliveryAssignmentSummary {
  description: string | null;
  rubric: DeliveryAssignmentRubricItem[] | null;
  items: DeliveryAssignmentItem[];
  contentEditable: boolean;
}

export interface CreateDeliveryAssignmentPayload {
  id: string;
  title: string;
  description?: string | null;
  dueAt?: string | null;
  moduleId?: string;
  lessonId?: string;
  blueprint?: {
    items: AssignmentBlueprintItem[];
    rubric: AssignmentRubricCategory[] | null;
    allowResubmission: boolean;
  };
}

export interface CreateDeliveryAssignmentFromTemplatePayload {
  templateId: string;
  title?: string;
  description?: string | null;
  dueAt?: string | null;
  allowResubmission?: boolean;
  rubric?: AssignmentRubricCategory[];
}

export interface UpdateDeliveryAssignmentPayload {
  title?: string;
  description?: string | null;
  dueAt?: string | null;
  allowResubmission?: boolean;
  items?: DeliveryAssignmentItem[];
  rubric?: DeliveryAssignmentRubricItem[] | null;
}

export type TeacherSubmissionState = 'NOT_SUBMITTED' | 'SUBMITTED' | 'GRADED';
export type TeacherSubmissionStateFilter = 'ALL' | TeacherSubmissionState;

export interface TeacherSubmissionListParams {
  page: number;
  limit: number;
  state?: Exclude<TeacherSubmissionStateFilter, 'ALL'>;
  q?: string;
}

export interface TeacherSubmissionGrade {
  percent: number;
  level: string;
  letter: string;
}

export interface TeacherSubmissionListItem {
  studentId: string;
  name: string;
  steamxId: string;
  submissionId: string | null;
  state: TeacherSubmissionState;
  submittedAt: string | null;
  isLate: boolean;
  grade: TeacherSubmissionGrade | null;
}

export interface TeacherSubmissionAnswer {
  itemId: string;
  answerText: string | null;
  selectedOptionId: string | null;
}

export interface TeacherSubmissionFile {
  id: string;
  itemId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
}

export interface TeacherSubmissionDetailedGrade extends TeacherSubmissionGrade {
  rubricLevels: string[] | null;
  feedback: string | null;
  gradedAt: string;
  gradedBy: { id: string; name: string } | null;
}

export interface TeacherSubmissionDetail {
  student: { id: string; name: string; steamxId: string };
  assignment: {
    id: string;
    title: string;
    dueAt: string | null;
    rubric: DeliveryAssignmentRubricItem[] | null;
    items: DeliveryAssignmentItem[];
  };
  submission: {
    id: string;
    state: 'SUBMITTED' | 'GRADED';
    submittedAt: string;
    isLate: boolean;
    answers: TeacherSubmissionAnswer[];
    files: TeacherSubmissionFile[];
    grade: TeacherSubmissionDetailedGrade | null;
  };
}

export interface TeacherSubmissionFileDownload {
  url: string;
  expiresAt: string;
}

export interface GradeTeacherSubmissionPayload {
  submittedAt: string;
  level?: string;
  rubricLevels?: string[];
  feedback?: string | null;
}
