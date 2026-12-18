import { Injectable } from '@nestjs/common';
import { DUE_SOON_DAYS } from '../dashboard.constants.js';
import { StudentAssignmentsResponseDto } from '../dto/student-assignments-response.dto.js';
import { StudentCourseResponseDto } from '../dto/student-course-response.dto.js';
import { StudentRecentGradesResponseDto } from '../dto/student-recent-grades-response.dto.js';
import { StudentDashboardRepository } from './student-dashboard.repository.js';
import {
  toStudentAssignmentsResponse,
  toStudentCourseResponse,
  toStudentRecentGradesResponse,
} from './student-dashboard.mapper.js';

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

@Injectable()
export class StudentDashboardService {
  constructor(private readonly dashboard: StudentDashboardRepository) {}

  async getCourses(studentId: string, schoolId: string): Promise<StudentCourseResponseDto[]> {
    const rows = await this.dashboard.findStudentCourses(studentId, schoolId);
    return rows.map(toStudentCourseResponse);
  }

  async getAssignments(
    studentId: string,
    schoolId: string,
  ): Promise<StudentAssignmentsResponseDto> {
    const now = new Date();
    const dueSoonEnd = new Date(now.getTime() + DUE_SOON_DAYS * MILLISECONDS_PER_DAY);
    const rows = await this.dashboard.findStudentAssignments(studentId, schoolId, now, dueSoonEnd);
    return toStudentAssignmentsResponse(rows);
  }

  async getRecentGrades(
    studentId: string,
    schoolId: string,
  ): Promise<StudentRecentGradesResponseDto> {
    const rows = await this.dashboard.findStudentRecentGrades(studentId, schoolId, new Date());
    return toStudentRecentGradesResponse(rows);
  }
}
