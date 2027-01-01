import type { ContentStatus } from '@/lib/content-status';
import type { Paginated } from '@/lib/pagination';

export type AssignmentTemplateStatus = Extract<ContentStatus, 'DRAFT' | 'ACTIVE' | 'ARCHIVED'>;
export type AssignmentTemplateStatusFilter = AssignmentTemplateStatus | 'ALL';
/** How far one student is with an assignment. */
export type SubmissionState = 'NOT_SUBMITTED' | 'SUBMITTED' | 'GRADED';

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
  courseTitle: string;
  /** The linked module, or the linked lesson's module. */
  moduleTitle: string | null;
  lessonTitle: string | null;
  /** Admin list and detail only. */
  deliveryCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface AssignmentTemplate extends AssignmentTemplateSummary {
  description: string | null;
  createdById: string | null;
  blueprint: AssignmentBlueprint;
}

export interface AssignmentRubricCategory {
  name: string;
  description: string | null;
}

export type AssignmentAllowedFileType = 'PDF' | 'IMAGE' | 'PPTX';

export interface AssignmentBlueprintOption {
  text: string;
  isCorrect: boolean;
}

export type AssignmentBlueprintItem =
  | {
      type: 'SINGLE_CHOICE';
      prompt: string;
      options: AssignmentBlueprintOption[];
    }
  | {
      type: 'TEXT';
      prompt: string;
      config?: { maxLength: number };
    }
  | {
      type: 'FILE_UPLOAD';
      prompt: string;
      config: {
        maxFiles: number;
        maxSizeMb: number;
        allowedTypes: AssignmentAllowedFileType[];
      };
    };

export interface AssignmentDefaults {
  rubric: {
    size: number;
    categories: AssignmentRubricCategory[];
  };
  gradeLevels: { code: string; letter: string }[];
  limits: {
    titleMaxLength: number;
    descriptionMaxLength: number;
    maxItems: number;
    promptMaxLength: number;
    options: { min: number; max: number; textMaxLength: number };
    rubric: { nameMaxLength: number; descriptionMaxLength: number };
    text: { maxLength: number };
    fileUpload: {
      minFiles: number;
      maxFiles: number;
      minSizeMb: number;
      maxSizeMb: number;
      allowedTypes: AssignmentAllowedFileType[];
    };
    feedback: { maxLength: number };
  };
}

export interface AssignmentBlueprint {
  items: AssignmentBlueprintItem[];
  rubric: AssignmentRubricCategory[] | null;
  allowResubmission: boolean;
}

export interface CreateAssignmentTemplatePayload {
  courseId: string;
  moduleId?: string;
  lessonId?: string;
  title: string;
  description?: string | null;
  blueprint?: AssignmentBlueprint;
}

export interface UpdateAssignmentTemplatePayload {
  title?: string;
  description?: string | null;
  blueprint?: AssignmentBlueprint;
}

export interface AssignmentTemplateListParams {
  page: number;
  limit: number;
  courseId?: string;
  moduleId?: string;
  lessonId?: string;
  status?: AssignmentTemplateStatus;
  /** Matches the template title. */
  q?: string;
  sort?: AssignmentTemplateSort;
}

export type AssignmentTemplateSort = 'updated' | 'title' | 'created';

export type AssignmentTemplateListResponse = Paginated<AssignmentTemplateSummary>;
