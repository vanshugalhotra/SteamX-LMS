import { BadRequestException, Injectable } from '@nestjs/common';
import type { AuthContext } from '../auth/types/auth-context.js';
import { API_ERROR } from '../common/errors/api-errors.js';
import { CourseEntitlementService } from '../entitlement/course-entitlement.service.js';
import { SchoolsService } from '../schools/schools.service.js';
import type { SchoolReportQueryDto } from './dto/school-report-query.dto.js';
import type { SchoolReportResponseDto } from './dto/school-report-response.dto.js';
import { toSchoolReport } from './school-report.mapper.js';
import { SchoolReportRepository } from './school-report.repository.js';

@Injectable()
export class SchoolReportService {
  constructor(
    private readonly schools: SchoolsService,
    private readonly courseEntitlement: CourseEntitlementService,
    private readonly reports: SchoolReportRepository,
  ) {}

  /** Inactive schools have a report too. A missing school throws 404. */
  async findReport(
    actor: AuthContext,
    schoolId: string,
    period: SchoolReportQueryDto,
  ): Promise<SchoolReportResponseDto> {
    if (period.from !== undefined && period.to !== undefined && period.from > period.to) {
      throw new BadRequestException({
        ...API_ERROR.VALIDATION_ERROR,
        details: [{ field: 'to', errors: ['To must be on or after From.'] }],
      });
    }
    const school = await this.schools.findById(actor, schoolId);
    const today = await this.courseEntitlement.businessToday();
    const [people, subscriptions, deliveries, modules, teachings] = await Promise.all([
      this.reports.countPeople(schoolId),
      this.reports.findSubscriptions(schoolId, today),
      this.reports.findDeliveries(schoolId),
      this.reports.findModules(schoolId),
      this.reports.findTeachings(schoolId, period),
    ]);
    return {
      school,
      ...toSchoolReport({ people, subscriptions, deliveries, modules, teachings }, period, today),
    };
  }
}
