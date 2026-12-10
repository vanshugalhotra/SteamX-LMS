import { Injectable } from '@nestjs/common';
import { SchoolStatus, UserStatus, UserType } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export type AdminSummary = {
  schoolsWithValidSubscription: number;
  validSubscriptions: number;
  activeTeachers: number;
  activeStudents: number;
};

@Injectable()
export class DashboardRepository {
  constructor(private readonly prisma: PrismaService) {}

  async getAdminSummary(): Promise<AdminSummary> {
    const [row] = await this.prisma.$queryRaw<{ today: string }[]>`
      SELECT business_today()::text AS today
    `;
    if (!row) {
      throw new Error('business_today() did not return a date');
    }

    const today = dateValue(row.today);
    const subscriptionValidity = {
      startDate: { lte: today },
      endDate: { gte: today },
    };
    const activeSchool = { is: { status: SchoolStatus.ACTIVE } };

    const [validSubscriptions, schoolsWithValidSubscription, activeTeachers, activeStudents] =
      await Promise.all([
        this.prisma.subscription.count({
          where: {
            ...subscriptionValidity,
            school: activeSchool,
          },
        }),
        this.prisma.school.count({
          where: {
            status: SchoolStatus.ACTIVE,
            subscriptions: { some: subscriptionValidity },
          },
        }),
        this.prisma.user.count({
          where: {
            status: UserStatus.ACTIVE,
            userType: UserType.SCHOOL_STAFF,
            role: { is: { key: 'teacher' } },
            school: activeSchool,
          },
        }),
        this.prisma.user.count({
          where: {
            status: UserStatus.ACTIVE,
            userType: UserType.STUDENT,
            role: { is: { key: 'student' } },
            school: activeSchool,
          },
        }),
      ]);

    return {
      schoolsWithValidSubscription,
      validSubscriptions,
      activeTeachers,
      activeStudents,
    };
  }
}

function dateValue(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}
