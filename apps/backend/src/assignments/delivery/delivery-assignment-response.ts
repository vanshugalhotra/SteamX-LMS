/** Builds assignment detail responses with current counts and anchor visibility. */
import type { DeliveryAssignmentResponseDto } from '../dto/delivery-assignment-response.dto.js';
import { toDeliveryAssignmentResponse } from './delivery-assignments.mapper.js';
import type {
  AssignmentDetailRecord,
  DeliveryAssignmentsRepository,
} from './delivery-assignments.repository.js';

/** Loads current submission counts and anchor visibility, then maps a delivery assignment detail response. */
export async function toDeliveryAssignmentDetailResponse(
  assignments: DeliveryAssignmentsRepository,
  assignment: AssignmentDetailRecord,
): Promise<DeliveryAssignmentResponseDto> {
  const [counts, releasedAnchors] = await Promise.all([
    assignments.findCounts([assignment.id]),
    assignments.findReleasedAnchorIds([assignment.id]),
  ]);
  return toDeliveryAssignmentResponse(
    assignment,
    { ...counts.get(assignment.id)!, itemCount: assignment.items.length },
    releasedAnchors.has(assignment.id),
  );
}
