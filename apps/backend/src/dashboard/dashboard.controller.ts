import { Controller, ForbiddenException, Get } from '@nestjs/common';
import { ApiForbiddenResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentAuth } from '../auth/decorators/current-auth.decorator.js';
import { RequirePermission } from '../auth/decorators/require-permission.decorator.js';
import { PERMISSION } from '../auth/permissions.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import { ApiProtectedController } from '../common/decorators/api-protected-controller.decorator.js';
import { API_ERROR } from '../common/errors/api-errors.js';
import { resolveStudentScope } from '../access/school-scope.js';
import { AdminAttentionResponseDto } from './dto/admin-attention-response.dto.js';
import { AdminSummaryResponseDto } from './dto/admin-summary-response.dto.js';
import { TeacherDeliveryResponseDto } from './dto/teacher-delivery-response.dto.js';
import { TeacherAssignmentsResponseDto } from './dto/teacher-assignments-response.dto.js';
import { TeacherToGradeResponseDto } from './dto/teacher-to-grade-response.dto.js';
import { TeacherStudentsAttentionResponseDto } from './dto/teacher-students-attention-response.dto.js';
import { StudentCourseResponseDto } from './dto/student-course-response.dto.js';
import { StudentAssignmentsResponseDto } from './dto/student-assignments-response.dto.js';
import { StudentRecentGradesResponseDto } from './dto/student-recent-grades-response.dto.js';
import { AdminDashboardService } from './admin/admin-dashboard.service.js';
import { StudentDashboardService } from './student/student-dashboard.service.js';
import { TeacherDashboardService } from './teacher/teacher-dashboard.service.js';

@ApiTags('Dashboard')
@ApiProtectedController()
@ApiForbiddenResponse({
  description: 'The required permission is missing, or Origin is invalid.',
})
@Controller({ path: 'dashboard' })
export class DashboardController {
  constructor(
    private readonly admin: AdminDashboardService,
    private readonly teacher: TeacherDashboardService,
    private readonly student: StudentDashboardService,
  ) {}

  // ─────────────────────────────────────────
  // GET /dashboard/admin/summary — Admin dashboard summary
  // ─────────────────────────────────────────
  @RequirePermission(PERMISSION.DASHBOARD_ADMIN)
  @Get('admin/summary')
  @ApiOperation({ summary: 'Get admin dashboard summary' })
  @ApiOkResponse({ description: 'Admin dashboard KPI summary.', type: AdminSummaryResponseDto })
  getAdminSummary(): Promise<AdminSummaryResponseDto> {
    return this.admin.getSummary();
  }

  // ─────────────────────────────────────────
  // GET /dashboard/admin/attention — Admin dashboard needs attention
  // ─────────────────────────────────────────
  @RequirePermission(PERMISSION.DASHBOARD_ADMIN)
  @Get('admin/attention')
  @ApiOperation({ summary: 'Get admin dashboard items needing attention' })
  @ApiOkResponse({
    description: 'Admin dashboard items requiring follow-up.',
    type: AdminAttentionResponseDto,
  })
  getAdminAttention(): Promise<AdminAttentionResponseDto> {
    return this.admin.getAttention();
  }

  // ─────────────────────────────────────────
  // GET /dashboard/teacher/deliveries — Teacher's deliveries
  // ─────────────────────────────────────────
  @RequirePermission(PERMISSION.DASHBOARD_TEACHER)
  @Get('teacher/deliveries')
  @ApiOperation({ summary: "Get the authenticated teacher's deliveries" })
  @ApiOkResponse({
    description: 'Active deliveries assigned to the authenticated teacher.',
    type: TeacherDeliveryResponseDto,
    isArray: true,
  })
  getTeacherDeliveries(@CurrentAuth() auth: AuthContext): Promise<TeacherDeliveryResponseDto[]> {
    const scope = this.teacherScope(auth);
    return this.teacher.getDeliveries(scope.teacherId, scope.schoolId);
  }

  // ─────────────────────────────────────────
  // GET /dashboard/student/courses — Student's courses
  // ─────────────────────────────────────────
  @RequirePermission(PERMISSION.DASHBOARD_STUDENT)
  @Get('student/courses')
  @ApiOperation({ summary: "Get the authenticated student's courses" })
  @ApiOkResponse({
    description:
      'Active delivery enrollments and their released lesson progress. The course with the latest lesson completion comes first; courses without one come last, by title.',
    type: StudentCourseResponseDto,
    isArray: true,
  })
  getStudentCourses(@CurrentAuth() auth: AuthContext): Promise<StudentCourseResponseDto[]> {
    const scope = this.studentScope(auth);
    return this.student.getCourses(scope.studentId, scope.schoolId);
  }

  // ─────────────────────────────────────────
  // GET /dashboard/student/assignments — Assignments not yet submitted
  // ─────────────────────────────────────────
  @RequirePermission(PERMISSION.DASHBOARD_STUDENT)
  @Get('student/assignments')
  @ApiOperation({ summary: "Get the authenticated student's assignments" })
  @ApiOkResponse({
    description:
      'Published, unsubmitted assignments in deliveries with current course access. An assignment anchored to a lesson appears only while that lesson is released and student-visible.',
    type: StudentAssignmentsResponseDto,
  })
  getStudentAssignments(@CurrentAuth() auth: AuthContext): Promise<StudentAssignmentsResponseDto> {
    const scope = this.studentScope(auth);
    return this.student.getAssignments(scope.studentId, scope.schoolId);
  }

  // ─────────────────────────────────────────
  // GET /dashboard/student/recent-grades — Recent graded submissions
  // ─────────────────────────────────────────
  @RequirePermission(PERMISSION.DASHBOARD_STUDENT)
  @Get('student/recent-grades')
  @ApiOperation({ summary: "Get the authenticated student's recent grades" })
  @ApiOkResponse({
    description:
      'Recent graded submissions from deliveries with current course access, for assignments the student can still open (published, lesson anchor released). Auto-graded scores are omitted until the due date has passed.',
    type: StudentRecentGradesResponseDto,
  })
  getStudentRecentGrades(
    @CurrentAuth() auth: AuthContext,
  ): Promise<StudentRecentGradesResponseDto> {
    const scope = this.studentScope(auth);
    return this.student.getRecentGrades(scope.studentId, scope.schoolId);
  }

  // ─────────────────────────────────────────
  // GET /dashboard/teacher/to-grade — Submissions awaiting grading
  // ─────────────────────────────────────────
  @RequirePermission(PERMISSION.DASHBOARD_TEACHER)
  @Get('teacher/to-grade')
  @ApiOperation({ summary: "Get the authenticated teacher's submissions awaiting grading" })
  @ApiOkResponse({
    description:
      "Submitted work from enrolled students in the authenticated teacher's deliveries with current course access.",
    type: TeacherToGradeResponseDto,
  })
  getTeacherToGrade(@CurrentAuth() auth: AuthContext): Promise<TeacherToGradeResponseDto> {
    const scope = this.teacherScope(auth);
    return this.teacher.getToGrade(scope.teacherId, scope.schoolId);
  }

  // ─────────────────────────────────────────
  // GET /dashboard/teacher/assignments — Assignment overview
  // ─────────────────────────────────────────
  @RequirePermission(PERMISSION.DASHBOARD_TEACHER)
  @Get('teacher/assignments')
  @ApiOperation({ summary: "Get the authenticated teacher's assignment overview" })
  @ApiOkResponse({
    description:
      "Due soon, overdue, and draft assignments in the authenticated teacher's deliveries with current course access.",
    type: TeacherAssignmentsResponseDto,
  })
  getTeacherAssignments(@CurrentAuth() auth: AuthContext): Promise<TeacherAssignmentsResponseDto> {
    const scope = this.teacherScope(auth);
    return this.teacher.getAssignments(scope.teacherId, scope.schoolId);
  }

  // ─────────────────────────────────────────
  // GET /dashboard/teacher/students-attention — Students needing attention
  // ─────────────────────────────────────────
  @RequirePermission(PERMISSION.DASHBOARD_TEACHER)
  @Get('teacher/students-attention')
  @ApiOperation({ summary: "Get the authenticated teacher's students needing attention" })
  @ApiOkResponse({
    description:
      'Inactive students and students with overdue assignments in active deliveries with current course access. At most 50.',
    type: TeacherStudentsAttentionResponseDto,
  })
  getTeacherStudentsAttention(
    @CurrentAuth() auth: AuthContext,
  ): Promise<TeacherStudentsAttentionResponseDto> {
    const scope = this.teacherScope(auth);
    return this.teacher.getStudentsAttention(scope.teacherId, scope.schoolId);
  }

  private teacherScope(auth: AuthContext): { teacherId: string; schoolId: string } {
    if (auth.schoolId === null) {
      throw new ForbiddenException(API_ERROR.FORBIDDEN);
    }
    return { teacherId: auth.userId, schoolId: auth.schoolId };
  }

  private studentScope(auth: AuthContext): { studentId: string; schoolId: string } {
    return resolveStudentScope(auth);
  }
}
