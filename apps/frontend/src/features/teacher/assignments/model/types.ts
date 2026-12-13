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
