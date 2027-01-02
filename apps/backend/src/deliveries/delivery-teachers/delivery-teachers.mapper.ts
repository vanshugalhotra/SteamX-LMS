import type { DeliveryTeacherRecord } from './delivery-teachers.repository.js';
import type { DeliveryTeacherResponseDto } from './dto/delivery-teacher-response.dto.js';

/**
 * Shapes one teacher assignment for the delivery teacher API.
 * @param assignment Stored assignment with teacher and actor display fields.
 * @returns The public teacher assignment response.
 */
export function toDeliveryTeacherResponse(
  assignment: DeliveryTeacherRecord,
): DeliveryTeacherResponseDto {
  return {
    id: assignment.id,
    teacherId: assignment.teacherId,
    name: assignment.teacher.user.name,
    steamxId: assignment.teacher.user.steamxId,
    accountStatus: assignment.teacher.user.status,
    assignedAt: assignment.assignedAt,
    assignedBy: assignment.assignedBy,
    removedAt: assignment.removedAt,
    removedBy: assignment.removedBy,
  };
}
