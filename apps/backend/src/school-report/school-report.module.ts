import { Module } from '@nestjs/common';
import { EntitlementModule } from '../entitlement/entitlement.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { SchoolsModule } from '../schools/schools.module.js';
import { SchoolReportController } from './school-report.controller.js';
import { SchoolReportRepository } from './school-report.repository.js';
import { SchoolReportService } from './school-report.service.js';

@Module({
  imports: [EntitlementModule, PrismaModule, SchoolsModule],
  controllers: [SchoolReportController],
  providers: [SchoolReportRepository, SchoolReportService],
})
export class SchoolReportModule {}
