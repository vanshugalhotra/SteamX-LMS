/** Old and new values of a delivery assignment, for the audit log. */
import { auditChanges, type AuditChanges } from '../../audit/audit-changes.js';
import { toAssignmentBlueprint } from '../blueprint/assignment-blueprint.mapper.js';
import { auditBlueprintChanges } from '../blueprint/blueprint-audit.js';
import type { AssignmentDetailRecord } from './delivery-assignments.repository.js';

/** Pass null as `before` for a new assignment, as `after` for a deleted one. */
export function assignmentAuditChanges(
  before: AssignmentDetailRecord | null,
  after: AssignmentDetailRecord | null,
): AuditChanges {
  return {
    ...auditChanges(before && metadata(before), after && metadata(after)),
    ...auditBlueprintChanges(
      before && toAssignmentBlueprint(before),
      after && toAssignmentBlueprint(after),
    ),
  };
}

function metadata({ title, description, dueAt }: AssignmentDetailRecord) {
  return { title, description, dueAt };
}
