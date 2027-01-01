/** Every signed-in page lives under this prefix. */
export const APP_BASE = '/steamx';
const ADMIN_BASE = `${APP_BASE}/admin`;
const TEACHER_BASE = `${APP_BASE}/teacher`;
const STUDENT_BASE = `${APP_BASE}/student`;

export const PATHS = {
  home: '/',
  login: '/login',
  changePassword: '/change-password',
  admin: {
    base: ADMIN_BASE,
    dashboard: `${ADMIN_BASE}/dashboard`,
    schools: `${ADMIN_BASE}/schools`,
    schoolNew: `${ADMIN_BASE}/schools/new`,
    schoolView: (id: string) => `${ADMIN_BASE}/schools/${id}`,
    schoolReport: (id: string) => `${ADMIN_BASE}/schools/${id}/report`,
    schoolEdit: (id: string) => `${ADMIN_BASE}/schools/${id}/edit`,
    teachers: `${ADMIN_BASE}/teachers`,
    teacherNew: `${ADMIN_BASE}/teachers/new`,
    teacherEdit: (id: string) => `${ADMIN_BASE}/teachers/${id}/edit`,
    students: `${ADMIN_BASE}/students`,
    studentNew: `${ADMIN_BASE}/students/new`,
    studentEdit: (id: string) => `${ADMIN_BASE}/students/${id}/edit`,
    classSections: `${ADMIN_BASE}/class-sections`,
    classSectionNew: `${ADMIN_BASE}/class-sections/new`,
    classSectionEdit: (id: string) => `${ADMIN_BASE}/class-sections/${id}/edit`,
    courses: `${ADMIN_BASE}/courses`,
    courseNew: `${ADMIN_BASE}/courses/new`,
    courseEdit: (id: string) => `${ADMIN_BASE}/courses/${id}/edit`,
    courseCurriculum: (id: string) => `${ADMIN_BASE}/courses/${id}/curriculum`,
    /** What a school gets with the course. */
    coursePublished: (id: string) => `${ADMIN_BASE}/courses/${id}/published`,
    lessonEdit: (id: string) => `${ADMIN_BASE}/lessons/${id}/edit`,
    /** The same page, opened on its Preview view. */
    lessonPreview: (id: string) => `${ADMIN_BASE}/lessons/${id}/edit?view=preview`,
    deliveries: `${ADMIN_BASE}/deliveries`,
    assignmentTemplates: `${ADMIN_BASE}/assignments`,
    assignmentTemplateNew: `${ADMIN_BASE}/assignments/new`,
    assignmentTemplateEdit: (id: string) => `${ADMIN_BASE}/assignments/${id}/edit`,
    deliveryNew: `${ADMIN_BASE}/deliveries/new`,
    deliveryTeachers: (id: string) => `${ADMIN_BASE}/deliveries/${id}/teachers`,
    deliveryStudents: (id: string) => `${ADMIN_BASE}/deliveries/${id}/students`,
    subscriptions: `${ADMIN_BASE}/subscriptions`,
    subscriptionNew: `${ADMIN_BASE}/subscriptions/new`,
    subscriptionEdit: (id: string) => `${ADMIN_BASE}/subscriptions/${id}/edit`,
    subscriptionRenew: (id: string) => `${ADMIN_BASE}/subscriptions/${id}/renew`,
    assets: `${ADMIN_BASE}/assets`,
    assetUpload: `${ADMIN_BASE}/assets/upload`,
    assetView: (id: string) => `${ADMIN_BASE}/assets/${id}`,
    admins: `${ADMIN_BASE}/admins`,
    adminNew: `${ADMIN_BASE}/admins/new`,
    adminEdit: (id: string) => `${ADMIN_BASE}/admins/${id}/edit`,
    credentialResets: `${ADMIN_BASE}/credential-resets`,
    auditLogs: `${ADMIN_BASE}/audit-logs`,
  },
  teacher: {
    base: TEACHER_BASE,
    dashboard: `${TEACHER_BASE}/dashboard`,
    deliveries: `${TEACHER_BASE}/deliveries`,
    assignments: `${TEACHER_BASE}/assignments`,
    delivery: (id: string) => `${TEACHER_BASE}/deliveries/${id}`,
    deliveryStudents: (id: string) => `${TEACHER_BASE}/deliveries/${id}/students`,
    deliveryStudent: (deliveryId: string, studentId: string) =>
      `${TEACHER_BASE}/deliveries/${deliveryId}/students/${studentId}`,
    deliveryLesson: (deliveryId: string, lessonId: string) =>
      `${TEACHER_BASE}/deliveries/${deliveryId}/lessons/${lessonId}`,
    deliveryStudentNew: (id: string) => `${TEACHER_BASE}/deliveries/${id}/students/new`,
    deliveryGrades: (id: string) => `${TEACHER_BASE}/deliveries/${id}/grades`,
    deliveryAssignments: (id: string) => `${TEACHER_BASE}/deliveries/${id}/assignments`,
    deliveryAssignment: (deliveryId: string, assignmentId: string) =>
      `${TEACHER_BASE}/deliveries/${deliveryId}/assignments/${assignmentId}`,
    deliveryAssignmentNew: (deliveryId: string) =>
      `${TEACHER_BASE}/deliveries/${deliveryId}/assignments/new`,
    deliveryAssignmentTemplate: (deliveryId: string) =>
      `${TEACHER_BASE}/deliveries/${deliveryId}/assignments/use-template`,
    deliveryAssignmentEdit: (deliveryId: string, assignmentId: string) =>
      `${TEACHER_BASE}/deliveries/${deliveryId}/assignments/${assignmentId}/edit`,
    deliveryAssignmentSubmissions: (deliveryId: string, assignmentId: string) =>
      `${TEACHER_BASE}/deliveries/${deliveryId}/assignments/${assignmentId}/submissions`,
    teacherSubmissionDetail: (deliveryId: string, assignmentId: string, submissionId: string) =>
      `${TEACHER_BASE}/deliveries/${deliveryId}/assignments/${assignmentId}/submissions/${submissionId}`,
  },
  student: {
    base: STUDENT_BASE,
    dashboard: `${STUDENT_BASE}/dashboard`,
    courses: `${STUDENT_BASE}/courses`,
    assignments: `${STUDENT_BASE}/assignments`,
    grades: `${STUDENT_BASE}/grades`,
    assignment: (deliveryId: string, assignmentId: string) =>
      `${STUDENT_BASE}/assignments/${deliveryId}/${assignmentId}`,
    course: (deliveryId: string) => `${STUDENT_BASE}/courses/${deliveryId}`,
    lesson: (deliveryId: string, lessonId: string) =>
      `${STUDENT_BASE}/courses/${deliveryId}/lessons/${lessonId}`,
  },
} as const;

/** Adds list filters or create form presets to a path. Empty values are left out. */
export function withParams(path: string, params: Record<string, string | undefined>) {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value) search.set(name, value);
  }
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}
