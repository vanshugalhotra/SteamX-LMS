import { deliveryDisplayName } from '../access/delivery-access.service.js';
import { toCourseThumbnail } from '../curriculum/courses/course-thumbnail.mapper.js';
import type { DeliveryRecord } from './deliveries.repository.js';
import type {
  DeliveryEnrollmentRecord,
  EnrollableStudentRecord,
} from './enrollments/delivery-enrollments.repository.js';
import type { DeliveryResponseDto } from './dto/delivery-response.dto.js';
import type { DeliveryEnrollmentResponseDto } from './enrollments/dto/delivery-enrollment-response.dto.js';
import type { EnrollableStudentResponseDto } from './enrollments/dto/enrollable-student-response.dto.js';

/**
 * Builds the delivery response, including a display name and subscription-state snapshot.
 * @param delivery Stored delivery with its course and active teachers.
 * @param subscriptionActive Current access state for this school-course pair.
 * @param activeStudentCount ACTIVE enrollments in this delivery.
 * @returns The public delivery response.
 */
export function toDeliveryResponse(
  delivery: DeliveryRecord,
  subscriptionActive: boolean,
  activeStudentCount: number,
): DeliveryResponseDto {
  return {
    id: delivery.id,
    schoolId: delivery.schoolId,
    schoolName: delivery.school.name,
    course: {
      id: delivery.course.id,
      title: delivery.course.title,
      thumbnail: toCourseThumbnail(delivery.course),
    },
    label: delivery.label,
    academicYear: delivery.academicYear,
    status: delivery.status,
    displayName: deliveryDisplayName(delivery),
    subscriptionActive,
    activeTeachers: delivery.teachers.map(({ teacher }) => teacher.user),
    activeStudentCount,
    createdAt: delivery.createdAt,
    updatedAt: delivery.updatedAt,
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
    // One row per student and delivery, so at most one.
    previousEnrollment: student.studentProfile.enrollments[0]?.status ?? null,
  };
}
