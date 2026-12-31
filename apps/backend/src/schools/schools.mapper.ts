import type { School } from '../generated/prisma/client.js';
import type { SchoolPurgeResponseDto } from './dto/school-purge-response.dto.js';
import type { SchoolResponseDto } from './dto/school-response.dto.js';

/** Copies only the documented counts, so a new key in purge_school() can't leak into the API unreviewed. */
export function toSchoolPurgeResponse(counts: Record<string, number>): SchoolPurgeResponseDto {
  return {
    submission_files: counts.submission_files ?? 0,
    submission_answers: counts.submission_answers ?? 0,
    submissions: counts.submissions ?? 0,
    assignment_item_options: counts.assignment_item_options ?? 0,
    assignment_items: counts.assignment_items ?? 0,
    assignments: counts.assignments ?? 0,
    lesson_completions: counts.lesson_completions ?? 0,
    delivery_lesson_releases: counts.delivery_lesson_releases ?? 0,
    delivery_lesson_teachings: counts.delivery_lesson_teachings ?? 0,
    delivery_enrollments: counts.delivery_enrollments ?? 0,
    delivery_teachers: counts.delivery_teachers ?? 0,
    deliveries: counts.deliveries ?? 0,
    subscriptions: counts.subscriptions ?? 0,
    student_profiles: counts.student_profiles ?? 0,
    teacher_profiles: counts.teacher_profiles ?? 0,
    users: counts.users ?? 0,
    class_sections: counts.class_sections ?? 0,
    schools: counts.schools ?? 0,
  };
}

export function toSchoolResponse(school: School): SchoolResponseDto {
  return {
    id: school.id,
    code: school.code,
    name: school.name,
    streetAddress: school.streetAddress,
    city: school.city,
    state: school.state,
    postalCode: school.postalCode,
    country: school.country,
    contactName: school.contactName,
    contactEmail: school.contactEmail,
    contactPhone: school.contactPhone,
    status: school.status,
    createdAt: school.createdAt,
    updatedAt: school.updatedAt,
  };
}
