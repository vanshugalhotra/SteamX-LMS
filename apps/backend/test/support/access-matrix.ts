/**
 * Access regression matrix: one row per scoped route with the expected status for every actor,
 * plus the allowlist of routes that have no record scope. Pure data so the unit-level coverage
 * check (route-policy-coverage.spec.ts) can import it; test/e2e/access-matrix.e2e-spec.ts runs it.
 * See docs/access.md, "Adding a scoped route".
 */

export const MATRIX_ACTORS = [
  'admin',
  'teacher',
  'removedTeacher',
  'otherDeliveryTeacher',
  'otherSchoolTeacher',
  'student',
  'removedStudent',
] as const;

export type MatrixActor = (typeof MATRIX_ACTORS)[number];
export type ExpectedStatuses = Record<MatrixActor, number>;

/** Record ids from the fixture in access-matrix-fixture.ts. */
export type MatrixIds = {
  schoolA: string;
  schoolACode: string;
  sectionA: string;
  scratchSection: string;
  deletableSection: string;
  delivery: string;
  scratchDelivery: string;
  deletableDelivery: string;
  course: string;
  module: string;
  lesson: string;
  unreleasableLesson: string;
  asset: string;
  template: string;
  assignment: string;
  submission: string;
  submissionFile: string;
  submittedAt: string;
  draftAssignment: string;
  publishableAssignment: string;
  unpublishableAssignment: string;
  deletableAssignment: string;
  submittableAssignment: string;
  submittableItem: string;
  uploadAssignment: string;
  uploadItem: string;
  teacher: string;
  spareTeacher: string;
  student: string;
  enrollableStudent: string;
  unenrollableStudent: string;
  managedStudent: string;
  unmanagedStudent: string;
  editableUser: string;
  deletableUser: string;
};

export type MatrixRow = {
  /** `METHOD /path` exactly as the controller declares it, without the /api/v1 prefix. */
  route: string;
  /** Distinguishes several rows for one route. */
  note?: string;
  params?: (ids: MatrixIds) => Record<string, string>;
  body?: (ids: MatrixIds) => object;
  expect: ExpectedStatuses;
};

// -------------------- Status presets --------------------

/**
 * A record reached through a delivery: only an active delivery assignment opens it. Removed,
 * other-delivery and other-school teachers always get 404; students always get 403.
 */
function deliveryScoped(allowed: { admin: number; teacher: number }): ExpectedStatuses {
  return {
    ...allowed,
    removedTeacher: 404,
    otherDeliveryTeacher: 404,
    otherSchoolTeacher: 404,
    student: 403,
    removedStudent: 403,
  };
}

/** A school A record: any school A teacher passes, school B is 404, students are 403. */
function schoolScoped(admin: number, schoolATeacher: number): ExpectedStatuses {
  return {
    admin,
    teacher: schoolATeacher,
    removedTeacher: schoolATeacher,
    otherDeliveryTeacher: schoolATeacher,
    otherSchoolTeacher: 404,
    student: 403,
    removedStudent: 403,
  };
}

/** A list filtered to the caller's scope: every staff actor gets 200, students 403. */
const STAFF_LIST: ExpectedStatuses = { ...schoolScoped(200, 200), otherSchoolTeacher: 200 };

/** Admin-only by permission key: everyone else is 403 before any lookup. */
function adminOnly(admin: number): ExpectedStatuses {
  return {
    admin,
    teacher: 403,
    removedTeacher: 403,
    otherDeliveryTeacher: 403,
    otherSchoolTeacher: 403,
    student: 403,
    removedStudent: 403,
  };
}

/** Teacher dashboards read only the caller's own deliveries. */
const OWN_TEACHER_DATA: ExpectedStatuses = {
  ...adminOnly(403),
  teacher: 200,
  removedTeacher: 200,
  otherDeliveryTeacher: 200,
  otherSchoolTeacher: 200,
};

/** Student dashboards and course list read only the caller's own enrollments. */
const OWN_STUDENT_DATA: ExpectedStatuses = { ...adminOnly(403), student: 200, removedStudent: 200 };

/** Student-only learning under delivery 1: an ACTIVE enrollment opens it; staff are 403. */
function enrolledStudent(student: number): ExpectedStatuses {
  return { ...adminOnly(403), student, removedStudent: 404 };
}

/** Lesson reads: students need an ACTIVE enrollment, teachers an active delivery assignment. */
const LESSON_READ: ExpectedStatuses = {
  ...deliveryScoped({ admin: 403, teacher: 200 }),
  student: 200,
  removedStudent: 404,
};

/**
 * Student-only reads that load the delivery before rejecting staff, so only the assigned teacher
 * reaches the 403 and other teachers get 404. Deviates from the 403-before-404 order; recorded
 * as current behavior, see docs/access.md.
 */
const STUDENT_READ_AFTER_DELIVERY_LOAD: ExpectedStatuses = {
  ...deliveryScoped({ admin: 403, teacher: 403 }),
  student: 200,
  removedStudent: 404,
};

// -------------------- Matrix --------------------

const deliveryParam = (ids: MatrixIds) => ({ id: ids.delivery });
const assignmentParams = (assignment: keyof MatrixIds) => (ids: MatrixIds) => ({
  id: ids.delivery,
  assignmentId: ids[assignment],
});
const submissionParams = (ids: MatrixIds) => ({
  id: ids.delivery,
  assignmentId: ids.assignment,
  submissionId: ids.submission,
});
const NEW_PASSWORD = 'Matrix reset password 2026!';

export const ACCESS_MATRIX: MatrixRow[] = [
  // Deliveries
  { route: 'GET /deliveries', expect: STAFF_LIST },
  {
    route: 'GET /deliveries/:id',
    params: deliveryParam,
    expect: deliveryScoped({ admin: 200, teacher: 200 }),
  },
  {
    route: 'POST /deliveries',
    body: (ids) => ({
      schoolId: ids.schoolA,
      courseId: ids.course,
      academicYear: '2801-01',
      label: 'Matrix created',
    }),
    expect: adminOnly(201),
  },
  {
    route: 'PATCH /deliveries/:id',
    params: deliveryParam,
    body: () => ({ label: 'Matrix delivery' }),
    expect: adminOnly(200),
  },
  {
    route: 'PATCH /deliveries/:id/status',
    params: (ids) => ({ id: ids.scratchDelivery }),
    body: () => ({ status: 'ACTIVE' }),
    expect: adminOnly(200),
  },
  {
    route: 'DELETE /deliveries/:id',
    params: (ids) => ({ id: ids.deletableDelivery }),
    expect: adminOnly(204),
  },
  {
    route: 'POST /deliveries/:id/teachers',
    params: (ids) => ({ id: ids.scratchDelivery }),
    body: (ids) => ({ teacherId: ids.teacher }),
    expect: adminOnly(201),
  },
  {
    route: 'DELETE /deliveries/:id/teachers/:teacherId',
    params: (ids) => ({ id: ids.scratchDelivery, teacherId: ids.spareTeacher }),
    expect: adminOnly(204),
  },
  { route: 'GET /deliveries/:id/teachers', params: deliveryParam, expect: adminOnly(200) },

  // Enrollments
  {
    route: 'POST /deliveries/:id/enrollments',
    params: deliveryParam,
    body: (ids) => ({ studentIds: [ids.enrollableStudent] }),
    expect: deliveryScoped({ admin: 200, teacher: 200 }),
  },
  {
    route: 'GET /deliveries/:id/enrollments',
    params: deliveryParam,
    expect: deliveryScoped({ admin: 200, teacher: 200 }),
  },
  {
    route: 'GET /deliveries/:id/enrollable-students',
    params: deliveryParam,
    expect: deliveryScoped({ admin: 200, teacher: 200 }),
  },
  {
    route: 'DELETE /deliveries/:id/enrollments/:studentId',
    params: (ids) => ({ id: ids.delivery, studentId: ids.unenrollableStudent }),
    expect: deliveryScoped({ admin: 204, teacher: 204 }),
  },

  // Releases
  {
    route: 'GET /deliveries/:id/releases',
    params: deliveryParam,
    expect: deliveryScoped({ admin: 200, teacher: 200 }),
  },
  {
    route: 'PUT /deliveries/:id/releases/lessons/:lessonId',
    params: (ids) => ({ id: ids.delivery, lessonId: ids.lesson }),
    expect: deliveryScoped({ admin: 200, teacher: 200 }),
  },
  {
    route: 'DELETE /deliveries/:id/releases/lessons/:lessonId',
    params: (ids) => ({ id: ids.delivery, lessonId: ids.unreleasableLesson }),
    expect: deliveryScoped({ admin: 204, teacher: 204 }),
  },
  {
    route: 'POST /deliveries/:id/releases/modules/:moduleId',
    params: (ids) => ({ id: ids.delivery, moduleId: ids.module }),
    expect: deliveryScoped({ admin: 200, teacher: 200 }),
  },

  // Lessons marked as taught
  {
    route: 'PUT /deliveries/:id/teachings/lessons/:lessonId',
    params: (ids) => ({ id: ids.delivery, lessonId: ids.lesson }),
    expect: deliveryScoped({ admin: 200, teacher: 200 }),
  },
  {
    route: 'DELETE /deliveries/:id/teachings/lessons/:lessonId',
    params: (ids) => ({ id: ids.delivery, lessonId: ids.lesson }),
    expect: deliveryScoped({ admin: 204, teacher: 204 }),
  },

  // Delivery assignments (assignment.manage is teacher-only)
  {
    route: 'POST /deliveries/:id/assignments',
    params: deliveryParam,
    body: () => ({ title: 'Matrix assignment' }),
    expect: deliveryScoped({ admin: 403, teacher: 201 }),
  },
  {
    route: 'POST /deliveries/:id/assignments/from-template',
    params: deliveryParam,
    body: (ids) => ({ templateId: ids.template }),
    expect: deliveryScoped({ admin: 403, teacher: 201 }),
  },
  {
    route: 'GET /deliveries/:id/assignments',
    params: deliveryParam,
    expect: deliveryScoped({ admin: 403, teacher: 200 }),
  },
  {
    route: 'GET /deliveries/:id/assignments/:assignmentId',
    params: assignmentParams('assignment'),
    expect: deliveryScoped({ admin: 403, teacher: 200 }),
  },
  {
    route: 'PATCH /deliveries/:id/assignments/:assignmentId',
    params: assignmentParams('draftAssignment'),
    body: () => ({ title: 'Matrix renamed' }),
    expect: deliveryScoped({ admin: 403, teacher: 200 }),
  },
  {
    route: 'POST /deliveries/:id/assignments/:assignmentId/publish',
    params: assignmentParams('publishableAssignment'),
    expect: deliveryScoped({ admin: 403, teacher: 200 }),
  },
  {
    route: 'POST /deliveries/:id/assignments/:assignmentId/unpublish',
    params: assignmentParams('unpublishableAssignment'),
    expect: deliveryScoped({ admin: 403, teacher: 200 }),
  },
  {
    route: 'DELETE /deliveries/:id/assignments/:assignmentId',
    params: assignmentParams('deletableAssignment'),
    expect: deliveryScoped({ admin: 403, teacher: 204 }),
  },

  // Submissions and grading (submission.grade is teacher-only)
  {
    route: 'GET /deliveries/:id/assignments/:assignmentId/submissions',
    params: assignmentParams('assignment'),
    expect: deliveryScoped({ admin: 403, teacher: 200 }),
  },
  {
    route: 'GET /deliveries/:id/assignments/:assignmentId/submissions/:submissionId',
    params: submissionParams,
    expect: deliveryScoped({ admin: 403, teacher: 200 }),
  },
  {
    route:
      'GET /deliveries/:id/assignments/:assignmentId/submissions/:submissionId/files/:fileId/download',
    params: (ids) => ({ ...submissionParams(ids), fileId: ids.submissionFile }),
    expect: deliveryScoped({ admin: 403, teacher: 200 }),
  },
  {
    route: 'PUT /deliveries/:id/assignments/:assignmentId/submissions/:submissionId/grade',
    params: submissionParams,
    body: (ids) => ({ submittedAt: ids.submittedAt, level: '4' }),
    expect: deliveryScoped({ admin: 403, teacher: 200 }),
  },

  // Progress
  {
    route: 'GET /deliveries/:id/progress/students',
    params: deliveryParam,
    expect: deliveryScoped({ admin: 200, teacher: 200 }),
  },
  {
    route: 'GET /deliveries/:id/progress/students/:studentId',
    params: (ids) => ({ id: ids.delivery, studentId: ids.student }),
    expect: deliveryScoped({ admin: 200, teacher: 200 }),
  },
  {
    route: 'GET /deliveries/:id/grades',
    params: deliveryParam,
    expect: deliveryScoped({ admin: 200, teacher: 200 }),
  },

  // Users
  {
    route: 'POST /users/:id/reset-password',
    note: 'managed student',
    params: (ids) => ({ id: ids.managedStudent }),
    body: () => ({ newPassword: NEW_PASSWORD }),
    expect: deliveryScoped({ admin: 204, teacher: 204 }),
  },
  {
    route: 'POST /users/:id/reset-password',
    note: 'unmanaged student',
    params: (ids) => ({ id: ids.unmanagedStudent }),
    body: () => ({ newPassword: NEW_PASSWORD }),
    expect: deliveryScoped({ admin: 204, teacher: 404 }),
  },
  {
    route: 'POST /users/students',
    body: (ids) => ({
      name: 'Matrix Student',
      password: NEW_PASSWORD,
      schoolId: ids.schoolA,
      classSectionId: ids.sectionA,
    }),
    expect: schoolScoped(201, 201),
  },
  {
    route: 'POST /users/teachers',
    body: (ids) => ({ name: 'Matrix Teacher', password: NEW_PASSWORD, schoolId: ids.schoolA }),
    expect: adminOnly(201),
  },
  {
    route: 'POST /users/admins',
    body: () => ({ steamxId: 'MATRIXADMIN', name: 'Matrix Admin', password: NEW_PASSWORD }),
    expect: adminOnly(201),
  },
  { route: 'GET /users', expect: adminOnly(200) },
  {
    route: 'GET /users/:id',
    params: (ids) => ({ id: ids.managedStudent }),
    expect: adminOnly(200),
  },
  {
    route: 'PATCH /users/:id',
    params: (ids) => ({ id: ids.editableUser }),
    body: () => ({ name: 'Matrix Edited' }),
    expect: adminOnly(200),
  },
  {
    route: 'PATCH /users/:id/status',
    params: (ids) => ({ id: ids.editableUser }),
    body: () => ({ status: 'ACTIVE' }),
    expect: adminOnly(200),
  },
  {
    route: 'PATCH /users/:id/steamx-id',
    params: (ids) => ({ id: ids.editableUser }),
    body: (ids) => ({ steamxId: `${ids.schoolACode}-MATRX042` }),
    expect: adminOnly(200),
  },
  {
    route: 'DELETE /users/:id',
    params: (ids) => ({ id: ids.deletableUser }),
    expect: adminOnly(204),
  },

  // Assignment templates (reads only; writes are on the allowlist)
  { route: 'GET /assignment-templates', expect: STAFF_LIST },
  {
    route: 'GET /assignment-templates/:id',
    params: (ids) => ({ id: ids.template }),
    expect: deliveryScoped({ admin: 200, teacher: 200 }),
  },

  // Class sections
  { route: 'GET /class-sections', expect: STAFF_LIST },
  {
    route: 'GET /class-sections/:id',
    params: (ids) => ({ id: ids.sectionA }),
    expect: schoolScoped(200, 200),
  },
  {
    route: 'POST /class-sections',
    body: (ids) => ({ schoolId: ids.schoolA, className: 'Matrix Class' }),
    expect: adminOnly(201),
  },
  {
    route: 'PATCH /class-sections/:id',
    params: (ids) => ({ id: ids.scratchSection }),
    body: () => ({ className: 'Matrix Renamed' }),
    expect: adminOnly(200),
  },
  {
    route: 'DELETE /class-sections/:id',
    params: (ids) => ({ id: ids.deletableSection }),
    expect: adminOnly(204),
  },

  // Teacher and student dashboards (caller's own data, no record id)
  { route: 'GET /dashboard/teacher/deliveries', expect: OWN_TEACHER_DATA },
  { route: 'GET /dashboard/teacher/to-grade', expect: OWN_TEACHER_DATA },
  { route: 'GET /dashboard/teacher/assignments', expect: OWN_TEACHER_DATA },
  { route: 'GET /dashboard/teacher/students-attention', expect: OWN_TEACHER_DATA },
  { route: 'GET /dashboard/student/courses', expect: OWN_STUDENT_DATA },
  { route: 'GET /dashboard/student/assignments', expect: OWN_STUDENT_DATA },
  { route: 'GET /dashboard/student/recent-grades', expect: OWN_STUDENT_DATA },

  // Learning (students, through an ACTIVE enrollment)
  { route: 'GET /learning/courses', expect: OWN_STUDENT_DATA },
  {
    route: 'GET /learning/deliveries/:id/outline',
    params: deliveryParam,
    expect: enrolledStudent(200),
  },
  {
    route: 'GET /learning/deliveries/:id/progress',
    params: deliveryParam,
    expect: STUDENT_READ_AFTER_DELIVERY_LOAD,
  },
  {
    route: 'GET /learning/deliveries/:id/lessons/:lessonId/content',
    params: (ids) => ({ id: ids.delivery, lessonId: ids.lesson }),
    expect: LESSON_READ,
  },
  {
    route: 'GET /learning/deliveries/:id/lessons/:lessonId/assets/:assetId/access',
    params: (ids) => ({ id: ids.delivery, lessonId: ids.lesson, assetId: ids.asset }),
    expect: LESSON_READ,
  },
  {
    route: 'PUT /learning/deliveries/:id/lessons/:lessonId/completion',
    params: (ids) => ({ id: ids.delivery, lessonId: ids.lesson }),
    expect: enrolledStudent(200),
  },
  {
    route: 'GET /learning/deliveries/:id/grades',
    params: deliveryParam,
    expect: STUDENT_READ_AFTER_DELIVERY_LOAD,
  },
  {
    route: 'GET /learning/deliveries/:id/assignments',
    params: deliveryParam,
    expect: STUDENT_READ_AFTER_DELIVERY_LOAD,
  },
  {
    route: 'GET /learning/deliveries/:id/assignments/:assignmentId',
    params: assignmentParams('assignment'),
    expect: STUDENT_READ_AFTER_DELIVERY_LOAD,
  },
  {
    route: 'POST /learning/deliveries/:id/assignments/:assignmentId/items/:itemId/submission-files',
    params: (ids) => ({
      id: ids.delivery,
      assignmentId: ids.uploadAssignment,
      itemId: ids.uploadItem,
    }),
    body: () => ({ filename: 'matrix.pdf', mimeType: 'application/pdf', sizeBytes: 1024 }),
    expect: enrolledStudent(201),
  },
  {
    route: 'PUT /learning/deliveries/:id/assignments/:assignmentId/submission',
    params: assignmentParams('submittableAssignment'),
    body: (ids) => ({ answers: [{ itemId: ids.submittableItem, answerText: 'Matrix answer' }] }),
    expect: enrolledStudent(200),
  },
  {
    route:
      'GET /learning/deliveries/:id/assignments/:assignmentId/submission/files/:fileId/download',
    params: (ids) => ({
      id: ids.delivery,
      assignmentId: ids.assignment,
      fileId: ids.submissionFile,
    }),
    expect: STUDENT_READ_AFTER_DELIVERY_LOAD,
  },
];

// -------------------- No record scope --------------------

/**
 * Routes with no per-record scope decision: global resources (no school_id) or platform-only
 * screens, guarded by a permission key only admins hold. Every entry needs a reason.
 * @Public() and @AuthenticatedOnly() routes are exempt automatically.
 */
export const NO_RECORD_SCOPE: { reason: string; routes: string[] }[] = [
  {
    reason: 'Central curriculum (no school_id); admin-only by curriculum.read / curriculum.write',
    routes: [
      'POST /courses',
      'GET /courses',
      'GET /courses/:id',
      'PATCH /courses/:id',
      'PATCH /courses/:id/status',
      'DELETE /courses/:id',
      'GET /courses/:id/outline',
      'POST /courses/:courseId/modules',
      'GET /courses/:courseId/modules',
      'PUT /courses/:courseId/modules/order',
      'GET /modules/:id',
      'PATCH /modules/:id',
      'PATCH /modules/:id/status',
      'DELETE /modules/:id',
      'POST /modules/:moduleId/lessons',
      'GET /modules/:moduleId/lessons',
      'PUT /modules/:moduleId/lessons/order',
      'POST /lessons/:id/copy',
      'GET /lessons/:id',
      'PATCH /lessons/:id',
      'PATCH /lessons/:id/status',
      'DELETE /lessons/:id',
      'GET /lessons/:id/content',
      'PUT /lessons/:id/content',
    ],
  },
  {
    reason: 'Central assets (no school_id); admin-only by asset.read / asset.write',
    routes: [
      'GET /assets',
      'GET /assets/:id',
      'GET /assets/:id/access',
      'POST /assets',
      'PATCH /assets/:id/status',
      'PATCH /assets/:id',
      'DELETE /assets/:id',
      'POST /assets/:id/files',
      'GET /assets/:id/files/:fileId',
      'POST /assets/:id/files/:fileId/complete',
    ],
  },
  {
    reason:
      'Central assignment templates (no school_id); writes admin-only by assignment.template.manage',
    routes: [
      'POST /assignment-templates',
      'PATCH /assignment-templates/:id',
      'PATCH /assignment-templates/:id/status',
      'DELETE /assignment-templates/:id',
    ],
  },
  {
    reason:
      'Schools are the tenants themselves; admin-only by school.read / school.manage / school.purge',
    routes: [
      'POST /schools',
      'GET /schools',
      'GET /schools/:id',
      'GET /schools/:id/report',
      'PATCH /schools/:id',
      'PATCH /schools/:id/status',
      'POST /schools/:id/purge',
      'DELETE /schools/:id',
    ],
  },
  {
    reason: 'Subscriptions are platform-managed; admin-only by subscription.manage',
    routes: [
      'POST /subscriptions',
      'GET /subscriptions',
      'GET /subscriptions/:id',
      'PATCH /subscriptions/:id',
      'POST /subscriptions/:id/revoke',
      'POST /subscriptions/:id/renew',
    ],
  },
  {
    reason: 'Admin dashboard: platform-wide aggregates; admin-only by dashboard.admin',
    routes: ['GET /dashboard/admin/summary', 'GET /dashboard/admin/attention'],
  },
  {
    reason: 'Audit log: platform-wide history; admin-only by audit.read and assertPlatformStaff',
    routes: ['GET /audit-logs'],
  },
];
