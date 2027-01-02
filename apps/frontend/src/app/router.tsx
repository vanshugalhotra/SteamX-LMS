import { createBrowserRouter, redirect, type RouteObject } from 'react-router';
import {
  homeLoader,
  guestOnlyLoader,
  changePasswordLoader,
  roleProtectedLoader,
} from '@/features/auth/loaders';
import { PATHS } from '@/lib/paths';
import { RootFallback, RootError, NotFoundScreen } from './route-fallbacks';

/** Keeps the menu and header around a page that crashed, failed to load or doesn't exist. */
function insideLayout(base: string, pages: RouteObject[]): RouteObject[] {
  return [
    {
      errorElement: <RootError />,
      children: [...pages, { path: `${base}/*`, element: <NotFoundScreen /> }],
    },
  ];
}

export const router = createBrowserRouter([
  {
    HydrateFallback: RootFallback,
    errorElement: <RootError />,
    children: [
      { path: PATHS.home, loader: homeLoader },
      {
        path: PATHS.login,
        loader: guestOnlyLoader,
        lazy: async () => {
          const { LoginPage } = await import('@/features/auth/pages/LoginPage');
          return { Component: LoginPage };
        },
      },
      {
        path: PATHS.changePassword,
        loader: changePasswordLoader,
        lazy: async () => {
          const { ChangePasswordPage } = await import('@/features/auth/pages/ChangePasswordPage');
          return { Component: ChangePasswordPage };
        },
      },
      {
        loader: roleProtectedLoader('admin'),
        lazy: async () => {
          const { AdminLayout } = await import('@/features/admin/components/AdminLayout');
          return { Component: AdminLayout };
        },
        children: insideLayout(PATHS.admin.base, [
          {
            path: PATHS.admin.dashboard,
            lazy: async () => {
              const { DashboardPage } =
                await import('@/features/admin/dashboard/pages/DashboardPage');
              return { Component: DashboardPage };
            },
          },
          {
            path: PATHS.admin.deliveries,
            lazy: async () => {
              const { DeliveriesPage } =
                await import('@/features/admin/deliveries/pages/DeliveriesPage');
              return { Component: DeliveriesPage };
            },
          },
          {
            path: PATHS.admin.assignmentTemplates,
            lazy: async () => {
              const { AssignmentTemplatesPage } =
                await import('@/features/admin/assignment-templates/pages/AssignmentTemplatesPage');
              return { Component: AssignmentTemplatesPage };
            },
          },
          {
            path: PATHS.admin.assignmentTemplateNew,
            lazy: async () => {
              const { AssignmentTemplateCreatePage } =
                await import('@/features/admin/assignment-templates/pages/AssignmentTemplateCreatePage');
              return { Component: AssignmentTemplateCreatePage };
            },
          },
          {
            path: PATHS.admin.assignmentTemplateEdit(':id'),
            lazy: async () => {
              const { AssignmentTemplateEditPage } =
                await import('@/features/admin/assignment-templates/pages/AssignmentTemplateEditPage');
              return { Component: AssignmentTemplateEditPage };
            },
          },
          {
            path: PATHS.admin.deliveryNew,
            lazy: async () => {
              const { DeliveryCreatePage } =
                await import('@/features/admin/deliveries/pages/DeliveryCreatePage');
              return { Component: DeliveryCreatePage };
            },
          },
          {
            path: `${PATHS.admin.deliveries}/:id/:kind`,
            lazy: async () => {
              const { DeliveryManagementPage } =
                await import('@/features/admin/deliveries/pages/DeliveryManagementPage');
              return { Component: DeliveryManagementPage };
            },
          },
          {
            path: PATHS.admin.subscriptions,
            lazy: async () => {
              const { SubscriptionsPage } =
                await import('@/features/admin/subscriptions/pages/SubscriptionsPage');
              return { Component: SubscriptionsPage };
            },
          },
          {
            path: PATHS.admin.subscriptionNew,
            lazy: async () => {
              const { SubscriptionCreatePage } =
                await import('@/features/admin/subscriptions/pages/SubscriptionCreatePage');
              return { Component: SubscriptionCreatePage };
            },
          },
          {
            path: PATHS.admin.subscriptionEdit(':id'),
            lazy: async () => {
              const { SubscriptionEditPage } =
                await import('@/features/admin/subscriptions/pages/SubscriptionEditPage');
              return { Component: SubscriptionEditPage };
            },
          },
          {
            path: PATHS.admin.subscriptionRenew(':id'),
            lazy: async () => {
              const { SubscriptionRenewPage } =
                await import('@/features/admin/subscriptions/pages/SubscriptionRenewPage');
              return { Component: SubscriptionRenewPage };
            },
          },
          {
            path: PATHS.admin.schools,
            lazy: async () => {
              const { SchoolsPage } = await import('@/features/admin/schools/pages/SchoolsPage');
              return { Component: SchoolsPage };
            },
          },
          {
            path: PATHS.admin.schoolNew,
            lazy: async () => {
              const { SchoolCreatePage } =
                await import('@/features/admin/schools/pages/SchoolCreatePage');
              return { Component: SchoolCreatePage };
            },
          },
          {
            path: PATHS.admin.schoolView(':id'),
            lazy: async () => {
              const { SchoolPage } = await import('@/features/admin/schools/pages/SchoolPage');
              return { Component: SchoolPage };
            },
          },
          {
            path: PATHS.admin.schoolReport(':id'),
            lazy: async () => {
              const { SchoolReportPage } =
                await import('@/features/admin/schools/pages/SchoolReportPage');
              return { Component: SchoolReportPage };
            },
          },
          {
            path: PATHS.admin.schoolEdit(':id'),
            lazy: async () => {
              const { SchoolEditPage } =
                await import('@/features/admin/schools/pages/SchoolEditPage');
              return { Component: SchoolEditPage };
            },
          },
          {
            path: PATHS.admin.teachers,
            lazy: async () => {
              const { TeachersPage } = await import('@/features/admin/teachers/pages/TeachersPage');
              return { Component: TeachersPage };
            },
          },
          {
            path: PATHS.admin.teacherNew,
            lazy: async () => {
              const { TeacherCreatePage } =
                await import('@/features/admin/teachers/pages/TeacherCreatePage');
              return { Component: TeacherCreatePage };
            },
          },
          {
            path: PATHS.admin.teacherEdit(':id'),
            lazy: async () => {
              const { TeacherEditPage } =
                await import('@/features/admin/teachers/pages/TeacherEditPage');
              return { Component: TeacherEditPage };
            },
          },
          {
            path: PATHS.admin.students,
            lazy: async () => {
              const { StudentsPage } = await import('@/features/admin/students/pages/StudentsPage');
              return { Component: StudentsPage };
            },
          },
          {
            path: PATHS.admin.studentNew,
            lazy: async () => {
              const { StudentCreatePage } =
                await import('@/features/admin/students/pages/StudentCreatePage');
              return { Component: StudentCreatePage };
            },
          },
          {
            path: PATHS.admin.studentEdit(':id'),
            lazy: async () => {
              const { StudentEditPage } =
                await import('@/features/admin/students/pages/StudentEditPage');
              return { Component: StudentEditPage };
            },
          },
          {
            path: PATHS.admin.classSectionNew,
            lazy: async () => {
              const { ClassSectionCreatePage } =
                await import('@/features/admin/class-sections/pages/ClassSectionCreatePage');
              return { Component: ClassSectionCreatePage };
            },
          },
          {
            path: PATHS.admin.classSections,
            lazy: async () => {
              const { ClassSectionsPage } =
                await import('@/features/admin/class-sections/pages/ClassSectionsPage');
              return { Component: ClassSectionsPage };
            },
          },
          {
            path: PATHS.admin.classSectionEdit(':id'),
            lazy: async () => {
              const { ClassSectionEditPage } =
                await import('@/features/admin/class-sections/pages/ClassSectionEditPage');
              return { Component: ClassSectionEditPage };
            },
          },
          {
            path: PATHS.admin.courses,
            lazy: async () => {
              const { CoursesPage } = await import('@/features/admin/courses/pages/CoursesPage');
              return { Component: CoursesPage };
            },
          },
          {
            path: PATHS.admin.courseNew,
            lazy: async () => {
              const { CourseCreatePage } =
                await import('@/features/admin/courses/pages/CourseCreatePage');
              return { Component: CourseCreatePage };
            },
          },
          {
            path: PATHS.admin.courseEdit(':id'),
            lazy: async () => {
              const { CourseEditPage } =
                await import('@/features/admin/courses/pages/CourseEditPage');
              return { Component: CourseEditPage };
            },
          },
          {
            path: PATHS.admin.courseCurriculum(':id'),
            lazy: async () => {
              const { CourseCurriculumPage } =
                await import('@/features/admin/courses/pages/CourseCurriculumPage');
              return { Component: CourseCurriculumPage };
            },
          },
          {
            path: PATHS.admin.coursePublished(':id'),
            lazy: async () => {
              const { CoursePublishedPage } =
                await import('@/features/admin/courses/pages/CoursePublishedPage');
              return { Component: CoursePublishedPage };
            },
          },
          {
            path: PATHS.admin.lessonEdit(':id'),
            lazy: async () => {
              const { LessonEditorPage } =
                await import('@/features/admin/modules/lessons/pages/LessonEditorPage');
              return { Component: LessonEditorPage };
            },
          },
          {
            path: PATHS.admin.assets,
            lazy: async () => {
              const { AssetsPage } = await import('@/features/admin/assets/pages/AssetsPage');
              return { Component: AssetsPage };
            },
          },
          {
            path: PATHS.admin.assetUpload,
            lazy: async () => {
              const { AssetUploadPage } =
                await import('@/features/admin/assets/pages/AssetUploadPage');
              return { Component: AssetUploadPage };
            },
          },
          {
            path: PATHS.admin.assetView(':id'),
            lazy: async () => {
              const { AssetDetailPage } =
                await import('@/features/admin/assets/pages/AssetDetailPage');
              return { Component: AssetDetailPage };
            },
          },
          {
            path: PATHS.admin.admins,
            lazy: async () => {
              const { AdminsPage } = await import('@/features/admin/admins/pages/AdminsPage');
              return { Component: AdminsPage };
            },
          },
          {
            path: PATHS.admin.adminNew,
            lazy: async () => {
              const { AdminCreatePage } =
                await import('@/features/admin/admins/pages/AdminCreatePage');
              return { Component: AdminCreatePage };
            },
          },
          {
            path: PATHS.admin.adminEdit(':id'),
            lazy: async () => {
              const { AdminEditPage } = await import('@/features/admin/admins/pages/AdminEditPage');
              return { Component: AdminEditPage };
            },
          },
          {
            path: PATHS.admin.credentialResets,
            lazy: async () => {
              const { CredentialResetsPage } =
                await import('@/features/admin/credential-resets/pages/CredentialResetsPage');
              return { Component: CredentialResetsPage };
            },
          },
          {
            path: PATHS.admin.auditLogs,
            lazy: async () => {
              const { AuditLogsPage } =
                await import('@/features/admin/audit-logs/pages/AuditLogsPage');
              return { Component: AuditLogsPage };
            },
          },
          { path: PATHS.admin.base, loader: () => redirect(PATHS.admin.dashboard) },
        ]),
      },
      {
        loader: roleProtectedLoader('teacher'),
        lazy: async () => {
          const { TeacherLayout } = await import('@/features/teacher/components/TeacherLayout');
          return { Component: TeacherLayout };
        },
        children: insideLayout(PATHS.teacher.base, [
          {
            path: PATHS.teacher.dashboard,
            lazy: async () => {
              const { TeacherDashboardPage } =
                await import('@/features/teacher/dashboard/pages/TeacherDashboardPage');
              return { Component: TeacherDashboardPage };
            },
          },
          {
            path: PATHS.teacher.deliveries,
            lazy: async () => {
              const { TeacherDeliveriesPage } =
                await import('@/features/teacher/deliveries/pages/TeacherDeliveriesPage');
              return { Component: TeacherDeliveriesPage };
            },
          },
          {
            path: PATHS.teacher.assignments,
            lazy: async () => {
              const { TeacherAssignmentWorkspacePage } =
                await import('@/features/teacher/assignments/pages/TeacherAssignmentWorkspacePage');
              return { Component: TeacherAssignmentWorkspacePage };
            },
          },
          {
            path: `${PATHS.teacher.deliveries}/:id`,
            lazy: async () => {
              const { TeacherDeliveryPage } =
                await import('@/features/teacher/deliveries/pages/TeacherDeliveryPage');
              return { Component: TeacherDeliveryPage };
            },
          },
          {
            path: `${PATHS.teacher.deliveries}/:id/students`,
            lazy: async () => {
              const { TeacherDeliveryStudentsPage } =
                await import('@/features/teacher/deliveries/pages/TeacherDeliveryStudentsPage');
              return { Component: TeacherDeliveryStudentsPage };
            },
          },
          {
            path: `${PATHS.teacher.deliveries}/:id/grades`,
            lazy: async () => {
              const { TeacherDeliveryGradesPage } =
                await import('@/features/teacher/deliveries/pages/TeacherDeliveryGradesPage');
              return { Component: TeacherDeliveryGradesPage };
            },
          },
          {
            path: `${PATHS.teacher.deliveries}/:id/lessons/:lessonId`,
            lazy: async () => {
              const { TeacherLessonPage } =
                await import('@/features/teacher/deliveries/pages/TeacherLessonPage');
              return { Component: TeacherLessonPage };
            },
          },
          {
            path: `${PATHS.teacher.deliveries}/:id/students/new`,
            lazy: async () => {
              const { TeacherStudentCreatePage } =
                await import('@/features/teacher/deliveries/pages/TeacherStudentCreatePage');
              return { Component: TeacherStudentCreatePage };
            },
          },
          {
            path: `${PATHS.teacher.deliveries}/:id/students/:studentId`,
            lazy: async () => {
              const { TeacherDeliveryStudentPage } =
                await import('@/features/teacher/deliveries/pages/TeacherDeliveryStudentPage');
              return { Component: TeacherDeliveryStudentPage };
            },
          },
          {
            path: `${PATHS.teacher.deliveries}/:id/assignments`,
            lazy: async () => {
              const { TeacherAssignmentsPage } =
                await import('@/features/teacher/assignments/pages/TeacherAssignmentsPage');
              return { Component: TeacherAssignmentsPage };
            },
          },
          {
            path: `${PATHS.teacher.deliveries}/:id/assignments/new`,
            lazy: async () => {
              const { TeacherAssignmentCreatePage } =
                await import('@/features/teacher/assignments/pages/TeacherAssignmentCreatePage');
              return { Component: TeacherAssignmentCreatePage };
            },
          },
          {
            path: `${PATHS.teacher.deliveries}/:id/assignments/use-template`,
            lazy: async () => {
              const { TeacherAssignmentTemplatePage } =
                await import('@/features/teacher/assignments/pages/TeacherAssignmentTemplatePage');
              return { Component: TeacherAssignmentTemplatePage };
            },
          },
          {
            path: `${PATHS.teacher.deliveries}/:id/assignments/:assignmentId/edit`,
            lazy: async () => {
              const { TeacherAssignmentEditPage } =
                await import('@/features/teacher/assignments/pages/TeacherAssignmentEditPage');
              return { Component: TeacherAssignmentEditPage };
            },
          },
          {
            path: `${PATHS.teacher.deliveries}/:id/assignments/:assignmentId/submissions`,
            lazy: async () => {
              const { TeacherSubmissionRosterPage } =
                await import('@/features/teacher/assignments/pages/TeacherSubmissionRosterPage');
              return { Component: TeacherSubmissionRosterPage };
            },
          },
          {
            path: `${PATHS.teacher.deliveries}/:id/assignments/:assignmentId/submissions/:submissionId`,
            lazy: async () => {
              const { TeacherSubmissionRosterPage } =
                await import('@/features/teacher/assignments/pages/TeacherSubmissionRosterPage');
              return { Component: TeacherSubmissionRosterPage };
            },
          },
          {
            path: `${PATHS.teacher.deliveries}/:id/assignments/:assignmentId`,
            lazy: async () => {
              const { TeacherAssignmentDetailPage } =
                await import('@/features/teacher/assignments/pages/TeacherAssignmentDetailPage');
              return { Component: TeacherAssignmentDetailPage };
            },
          },
          { path: PATHS.teacher.base, loader: () => redirect(PATHS.teacher.dashboard) },
        ]),
      },
      {
        loader: roleProtectedLoader('student'),
        lazy: async () => {
          const { StudentLayout } = await import('@/features/student/components/StudentLayout');
          return { Component: StudentLayout };
        },
        children: insideLayout(PATHS.student.base, [
          {
            path: PATHS.student.dashboard,
            lazy: async () => {
              const { StudentDashboardPage } =
                await import('@/features/student/pages/StudentDashboardPage');
              return { Component: StudentDashboardPage };
            },
          },
          {
            path: PATHS.student.courses,
            lazy: async () => {
              const { StudentCoursesPage } =
                await import('@/features/student/pages/StudentCoursesPage');
              return { Component: StudentCoursesPage };
            },
          },
          {
            path: PATHS.student.assignments,
            lazy: async () => {
              const { StudentAssignmentsPage } =
                await import('@/features/student/pages/StudentAssignmentsPage');
              return { Component: StudentAssignmentsPage };
            },
          },
          {
            path: PATHS.student.grades,
            lazy: async () => {
              const { StudentGradesPage } =
                await import('@/features/student/pages/StudentGradesPage');
              return { Component: StudentGradesPage };
            },
          },
          {
            path: `${PATHS.student.assignments}/:deliveryId/:assignmentId`,
            lazy: async () => {
              const { StudentAssignmentDetailPage } =
                await import('@/features/student/pages/StudentAssignmentDetailPage');
              return { Component: StudentAssignmentDetailPage };
            },
          },
          {
            path: PATHS.student.lesson(':deliveryId', ':lessonId'),
            lazy: async () => {
              const { StudentLessonPage } =
                await import('@/features/student/pages/StudentLessonPage');
              return { Component: StudentLessonPage };
            },
          },
          {
            path: PATHS.student.course(':deliveryId'),
            lazy: async () => {
              const { StudentCoursePage } =
                await import('@/features/student/pages/StudentCoursePage');
              return { Component: StudentCoursePage };
            },
          },
          { path: PATHS.student.base, loader: () => redirect(PATHS.student.dashboard) },
        ]),
      },
      { path: '*', element: <NotFoundScreen /> },
    ],
  },
]);
