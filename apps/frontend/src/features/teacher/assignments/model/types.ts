import type {
  AssignmentBlueprintItem,
  AssignmentRubricCategory,
} from '@/features/assignments/model/types';

export type DeliveryAssignmentStatus = 'DRAFT' | 'UNPUBLISHED' | 'PUBLISHED';
export type DeliveryAssignmentItemType = 'SINGLE_CHOICE' | 'TEXT' | 'FILE_UPLOAD';

export interface DeliveryAssignmentListParams {
  page: number;
  limit: number;
  status?: DeliveryAssignmentStatus;
  /** Only assignments with work waiting for a grade. */
  needsGrading?: boolean;
  /** Matches the title. */
  q?: string;
  sort?: DeliveryAssignmentSort;
}

export type DeliveryAssignmentSort = 'updated' | 'due';

export interface DeliveryAssignmentOption {
  id: string;
  position: number;
  text: string;
  isCorrect: boolean;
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
  /** Students can open the linked lesson, or a lesson of the linked module. True without a link. */
  anchorReleased: boolean;
  /** Null for the teacher's own assignment. */
  sourceTemplateId: string | null;
  allowResubmission: boolean;
  hasRubric: boolean;
  itemCount: number;
  /** Also counts removed students. Above 0, content is locked and Delete is refused. */
  submissionCount: number;
  /** Enrolled students only, graded or not. */
  submittedCount: number;
  /** The graded part of `submittedCount`. */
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
  items?: AssignmentBlueprintItem[];
  rubric?: AssignmentRubricCategory[] | null;
}

export type TeacherSubmissionState = 'NOT_SUBMITTED' | 'SUBMITTED' | 'GRADED';

export interface TeacherSubmissionListParams {
  page: number;
  limit: number;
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

export type TeacherSubmissionItem = Omit<DeliveryAssignmentItem, 'options'> & {
  options: Omit<DeliveryAssignmentOption, 'isCorrect'>[];
};

export interface TeacherSubmissionDetail {
  student: { id: string; name: string; steamxId: string };
  assignment: {
    id: string;
    title: string;
    dueAt: string | null;
    rubric: DeliveryAssignmentRubricItem[] | null;
    /** Without correct answers; those come with the assignment. */
    items: TeacherSubmissionItem[];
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
