import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { ContentStatus, SchoolStatus, UserStatus } from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { addDateDays } from '../../src/subscriptions/subscription-rules.js';
import {
  createTwoSchoolFixture,
  createTestSchool,
  type TwoSchoolFixture,
} from '../support/factories/fixtures.js';
import { cleanupFixtures } from '../support/setup/cleanup.js';
import { createTestApp } from '../support/create-test-app.js';
import { loginAsCookie } from '../support/login.js';

describe('Dashboard endpoints (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let fixture: TwoSchoolFixture;
  let adminCookie: string;
  let teacherCookie: string;
  let studentCookie: string;
  let today: string;
  const courseIds: string[] = [];
  const extraSchoolIds: string[] = [];

  beforeAll(async () => {
    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    fixture = await createTwoSchoolFixture(prisma);
    [adminCookie, teacherCookie, studentCookie, today] = await Promise.all([
      loginAsCookie(app, fixture.admin),
      loginAsCookie(app, fixture.schoolA.teacher),
      loginAsCookie(app, fixture.schoolA.student),
      getToday(),
    ]);
  });

  afterEach(async () => {
    const schoolIds = [fixture.schoolA.school.id, fixture.schoolB.school.id, ...extraSchoolIds];
    await prisma.$transaction(async (tx) => {
      await tx.subscription.deleteMany({ where: { schoolId: { in: schoolIds } } });
      await tx.course.deleteMany({ where: { id: { in: courseIds } } });
    });
    await cleanupFixtures(
      prisma,
      [
        fixture.admin.id,
        fixture.schoolA.teacher.id,
        fixture.schoolA.student.id,
        fixture.schoolB.teacher.id,
        fixture.schoolB.student.id,
      ],
      schoolIds,
      [fixture.schoolA.section.id, fixture.schoolB.section.id],
    );
    courseIds.length = 0;
    extraSchoolIds.length = 0;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('counts valid subscriptions and active school users only', async () => {
    const [validCourse, expiredCourse, futureCourse, secondSchoolCourse, inactiveSchoolCourse] =
      await Promise.all([
        createActiveCourse(),
        createActiveCourse(),
        createActiveCourse(),
        createActiveCourse(),
        createActiveCourse(),
      ]);
    const inactiveSchool = await createTestSchool(prisma, 'Dashboard Inactive School');
    extraSchoolIds.push(inactiveSchool.id);
    await prisma.school.update({
      where: { id: inactiveSchool.id },
      data: { status: SchoolStatus.INACTIVE },
    });

    await Promise.all([
      createSubscription(fixture.schoolA.school.id, validCourse, today, addDateDays(today, 5)),
      createSubscription(
        fixture.schoolA.school.id,
        expiredCourse,
        addDateDays(today, -10),
        addDateDays(today, -1),
      ),
      createSubscription(
        fixture.schoolA.school.id,
        futureCourse,
        addDateDays(today, 1),
        addDateDays(today, 5),
      ),
      createSubscription(
        fixture.schoolB.school.id,
        secondSchoolCourse,
        today,
        addDateDays(today, 5),
      ),
      createSubscription(inactiveSchool.id, inactiveSchoolCourse, today, addDateDays(today, 5)),
      prisma.user.update({
        where: { id: fixture.schoolA.teacher.id },
        data: { status: UserStatus.INACTIVE },
      }),
      prisma.user.update({
        where: { id: fixture.schoolA.student.id },
        data: { status: UserStatus.INACTIVE },
      }),
    ]);

    await request(app.getHttpServer())
      .get('/api/v1/dashboard/admin/summary')
      .set('Cookie', adminCookie)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toStrictEqual({
          schoolsWithValidSubscription: 2,
          validSubscriptions: 2,
          activeTeachers: 1,
          activeStudents: 1,
        });
      });
  });

  it('counts each valid subscription while counting its school once', async () => {
    const [firstCourse, secondCourse] = await Promise.all([
      createActiveCourse(),
      createActiveCourse(),
    ]);
    await Promise.all([
      createSubscription(fixture.schoolA.school.id, firstCourse, today, addDateDays(today, 5)),
      createSubscription(fixture.schoolA.school.id, secondCourse, today, addDateDays(today, 5)),
    ]);

    await request(app.getHttpServer())
      .get('/api/v1/dashboard/admin/summary')
      .set('Cookie', adminCookie)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toStrictEqual({
          schoolsWithValidSubscription: 1,
          validSubscriptions: 2,
          activeTeachers: 2,
          activeStudents: 2,
        });
      });
  });

  it('requires an admin permission', async () => {
    const url = '/api/v1/dashboard/admin/summary';
    await request(app.getHttpServer()).get(url).expect(401);
    await request(app.getHttpServer()).get(url).set('Cookie', teacherCookie).expect(403);
    await request(app.getHttpServer()).get(url).set('Cookie', studentCookie).expect(403);
  });

  async function getToday(): Promise<string> {
    const [row] = await prisma.$queryRaw<{ today: string }[]>`
      SELECT business_today()::text AS today
    `;
    if (!row) {
      throw new Error('business_today() did not return a date');
    }
    return row.today;
  }

  async function createActiveCourse(): Promise<string> {
    const course = await prisma.course.create({
      data: {
        title: `Dashboard test course ${randomUUID()}`,
        status: ContentStatus.ACTIVE,
      },
      select: { id: true },
    });
    courseIds.push(course.id);
    return course.id;
  }

  async function createSubscription(
    schoolId: string,
    courseId: string,
    startDate: string,
    endDate: string,
  ): Promise<void> {
    await prisma.subscription.create({
      data: {
        schoolId,
        courseId,
        startDate: dateValue(startDate),
        endDate: dateValue(endDate),
        maxDeliveries: 3,
      },
    });
  }
});

function dateValue(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}
