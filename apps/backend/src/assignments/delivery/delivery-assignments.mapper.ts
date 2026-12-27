/** Maps assignment records to summary and teacher-visible detail responses. */
import type {
  DeliveryAssignmentItemResponseDto,
  DeliveryAssignmentResponseDto,
  DeliveryAssignmentSummaryDto,
} from '../dto/delivery-assignment-response.dto.js';
import type {
  AssignmentCounts,
  AssignmentDetailRecord,
  AssignmentListRecord,
} from './delivery-assignments.repository.js';
import { toAssignmentBlueprint } from '../blueprint/assignment-blueprint.mapper.js';
import { isAssignmentContentEditable } from './assignment-editability.js';

/** Maps one list record with page-level grouped counts. */
export function toDeliveryAssignmentSummary(
  assignment: AssignmentListRecord,
  counts: AssignmentCounts,
  anchorReleased: boolean,
): DeliveryAssignmentSummaryDto {
  return {
    id: assignment.id,
    title: assignment.title,
    status: assignment.status,
    dueAt: assignment.dueAt,
    moduleId: assignment.moduleId,
    lessonId: assignment.lessonId,
    anchorReleased,
    sourceTemplateId: assignment.sourceTemplateId,
    allowResubmission: assignment.allowResubmission,
    hasRubric: assignment.rubric !== null,
    ...counts,
    publishedAt: assignment.publishedAt,
    createdAt: assignment.createdAt,
    updatedAt: assignment.updatedAt,
  };
}

/** Maps a full record with its answer keys; teachers only, students have their own mapper. */
export function toDeliveryAssignmentResponse(
  assignment: AssignmentDetailRecord,
  counts: AssignmentCounts,
  anchorReleased: boolean,
): DeliveryAssignmentResponseDto {
  const blueprint = toAssignmentBlueprint(assignment);
  return {
    id: assignment.id,
    title: assignment.title,
    status: assignment.status,
    dueAt: assignment.dueAt,
    moduleId: assignment.moduleId,
    lessonId: assignment.lessonId,
    anchorReleased,
    sourceTemplateId: assignment.sourceTemplateId,
    allowResubmission: assignment.allowResubmission,
    hasRubric: assignment.rubric !== null,
    ...counts,
    publishedAt: assignment.publishedAt,
    createdAt: assignment.createdAt,
    updatedAt: assignment.updatedAt,
    description: assignment.description,
    rubric: blueprint.rubric,
    items: assignment.items.map(toItemResponse),
    contentEditable: isAssignmentContentEditable(
      assignment.status,
      counts.submissionCount > 0,
      assignment.sourceTemplateId !== null,
    ),
  };
}

/** Maps one question with its options and correct answers. */
function toItemResponse(
  item: AssignmentDetailRecord['items'][number],
): DeliveryAssignmentItemResponseDto {
  return {
    id: item.id,
    position: item.position,
    type: item.type,
    prompt: item.prompt,
    config: item.config,
    options: item.options.map((option) => ({
      id: option.id,
      position: option.position,
      text: option.text,
      isCorrect: option.isCorrect,
    })),
  };
}
