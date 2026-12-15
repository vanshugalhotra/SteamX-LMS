import type { DeliveryRecord } from './deliveries.repository.js';
import type {
  DeliveryEnrollmentRecord,
  EnrollableStudentRecord,
} from './enrollments/delivery-enrollments.repository.js';
import type { DeliveryTeacherRecord } from './delivery-teacher/delivery-teachers.repository.js';
import type { DeliveryResponseDto } from './dto/delivery-response.dto.js';
import type { DeliveryTeacherResponseDto } from './dto/delivery-teacher-response.dto.js';
import type { DeliveryEnrollmentResponseDto } from './enrollments/dto/delivery-enrollment-response.dto.js';
import type { EnrollableStudentResponseDto } from './enrollments/dto/enrollable-student-response.dto.js';

/**
 * Builds the delivery response, including a display name and subscription-state snapshot.
 * @param delivery Stored delivery and selected course fields.
 * @param subscriptionActive Current access state for this school-course pair.
 * @returns The public delivery response.
 */
export function toDeliveryResponse(
  delivery: DeliveryRecord,
  subscriptionActive: boolean,
): DeliveryResponseDto {
  return {
    id: delivery.id,
    schoolId: delivery.schoolId,
    course: delivery.course,
    label: delivery.label,
    academicYear: delivery.academicYear,
    status: delivery.status,
    displayName: `${delivery.course.title} - ${delivery.label} - ${delivery.academicYear}`,
    subscriptionActive,
    createdAt: delivery.createdAt,
    updatedAt: delivery.updatedAt,
  };
}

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
    assignedAt: assignment.assignedAt,
    assignedBy: assignment.assignedBy,
    removedAt: assignment.removedAt,
    removedBy: assignment.removedBy,
  };
}

/** Shapes an enrollment and its related student fields for the delivery enrollment API. */
export function toDeliveryEnrollmentResponse(
  enrollment: DeliveryEnrollmentRecord,
): DeliveryEnrollmentResponseDto {
  return {
    id: enrollment.id,
    studentId: enrollment.studentId,
    name: enrollment.student.user.name,
    steamxId: enrollment.student.user.steamxId,
    classSection: enrollment.student.classSection,
    status: enrollment.status,
    enrolledAt: enrollment.enrolledAt,
    enrolledBy: enrollment.enrolledBy,
    endedAt: enrollment.endedAt,
    endedBy: enrollment.endedBy,
  };
}

/**
 * Shapes one picker row. The repository query requires a student profile, so a missing one is a
 * broken invariant, not an expected case.
 */
export function toEnrollableStudentResponse(
  student: EnrollableStudentRecord,
): EnrollableStudentResponseDto {
  if (!student.studentProfile) {
    throw new Error(`Enrollable student ${student.id} has no student profile.`);
  }
  return {
    id: student.id,
    name: student.name,
    steamxId: student.steamxId,
    classSection: student.studentProfile.classSection,
  };
}
