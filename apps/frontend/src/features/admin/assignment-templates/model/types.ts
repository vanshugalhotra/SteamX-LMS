import type { ContentStatus } from '@/lib/content-status';
import type { Paginated } from '@/lib/pagination';

export type AssignmentTemplateStatus = Extract<ContentStatus, 'DRAFT' | 'ACTIVE' | 'ARCHIVED'>;
export type AssignmentTemplateStatusFilter = AssignmentTemplateStatus | 'ALL';
export type AssignmentItemType = 'SINGLE_CHOICE' | 'TEXT' | 'FILE_UPLOAD';

export interface AssignmentTemplateSummary {
  id: string;
  courseId: string;
  moduleId: string | null;
  lessonId: string | null;
  title: string;
  status: AssignmentTemplateStatus;
  itemCount: number;
  itemTypes: AssignmentItemType[];
  hasRubric: boolean;
  allowResubmission: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AssignmentTemplateListParams {
  page: number;
  limit: number;
  courseId?: string;
  moduleId?: string;
  lessonId?: string;
  status?: AssignmentTemplateStatus;
}

export type AssignmentTemplateListResponse = Paginated<AssignmentTemplateSummary>;
