/** Maps template records to safe summary and admin detail response DTOs. */
import { readAssignmentBlueprint } from '../blueprint/assignment-blueprint.mapper.js';
import type { AssignmentBlueprint, AssignmentItemType } from '../blueprint/blueprint.schema.js';
import type { AssignmentTemplateRecord } from './assignment-templates.repository.js';
import type {
  AssignmentTemplateResponseDto,
  AssignmentTemplateSummaryDto,
} from './dto/assignment-template-response.dto.js';

/** Maps computed blueprint metadata without including the blueprint itself. */
export function toAssignmentTemplateSummary(
  template: AssignmentTemplateRecord,
): AssignmentTemplateSummaryDto {
  const blueprint = readAssignmentBlueprint(template.blueprint);
  return mapSummary(template, blueprint);
}

/** Maps the full record, including answer-key fields for permission-protected reads. */
export function toAssignmentTemplateResponse(
  template: AssignmentTemplateRecord,
): AssignmentTemplateResponseDto {
  const blueprint = readAssignmentBlueprint(template.blueprint);
  const summary = mapSummary(template, blueprint);
  return {
    ...summary,
    description: template.description,
    createdById: template.createdById,
    blueprint,
  };
}

/** Builds summary metadata from a blueprint that has already been validated. */
function mapSummary(
  template: AssignmentTemplateRecord,
  blueprint: AssignmentBlueprint,
): AssignmentTemplateSummaryDto {
  return {
    id: template.id,
    courseId: template.courseId,
    moduleId: template.moduleId,
    lessonId: template.lessonId,
    courseTitle: template.course.title,
    moduleTitle: template.module?.title ?? template.lesson?.module.title ?? null,
    lessonTitle: template.lesson?.title ?? null,
    title: template.title,
    status: template.status,
    itemCount: blueprint.items.length,
    itemTypes: uniqueItemTypes(blueprint),
    hasRubric: blueprint.rubric !== null,
    allowResubmission: blueprint.allowResubmission,
    createdAt: template.createdAt,
    updatedAt: template.updatedAt,
  };
}

/** Returns the blueprint item types once each, preserving first-seen order. */
function uniqueItemTypes(blueprint: AssignmentBlueprint): AssignmentItemType[] {
  return [...new Set(blueprint.items.map((item) => item.type))];
}
