/** Old and new values of an assignment's questions and grading setup, for the audit log. */
import { isDeepStrictEqual } from 'node:util';
import { auditChanges, type AuditChanges } from '../../audit/audit-changes.js';
import type { AssignmentBlueprint } from './blueprint.schema.js';

/**
 * Questions are too large to keep, so only their count is recorded. An edited question keeps the
 * count, so `questions` can have the same old and new value.
 */
export function auditBlueprintChanges(
  before: AssignmentBlueprint | null,
  after: AssignmentBlueprint,
): AuditChanges {
  const questionsChanged = !isDeepStrictEqual(before?.items ?? [], after.items);
  return {
    ...auditChanges(before && gradingSetup(before), gradingSetup(after)),
    ...(questionsChanged && {
      questions: { old: before?.items.length ?? null, new: after.items.length },
    }),
  };
}

function gradingSetup({ rubric, allowResubmission }: AssignmentBlueprint) {
  return { rubric, allowResubmission };
}
