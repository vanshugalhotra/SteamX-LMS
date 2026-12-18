import { Module } from '@nestjs/common';
import { EntitlementModule } from '../entitlement/entitlement.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AdminDashboardRepository } from './admin/admin-dashboard.repository.js';
import { AdminDashboardService } from './admin/admin-dashboard.service.js';
import { DashboardController } from './dashboard.controller.js';
import { StudentDashboardRepository } from './student/student-dashboard.repository.js';
import { StudentDashboardService } from './student/student-dashboard.service.js';
import { TeacherDashboardRepository } from './teacher/teacher-dashboard.repository.js';
import { TeacherDashboardService } from './teacher/teacher-dashboard.service.js';

@Module({
  imports: [PrismaModule, EntitlementModule],
  controllers: [DashboardController],
  providers: [
    AdminDashboardRepository,
    AdminDashboardService,
    TeacherDashboardRepository,
    TeacherDashboardService,
    StudentDashboardRepository,
    StudentDashboardService,
  ],
})
export class DashboardModule {}
