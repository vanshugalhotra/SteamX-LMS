/**
 * Proves each shared status fragment in src/entitlement/status-rules.ts selects exactly the rows the literal
 * predicate it replaced selected. The fixture seeds every enum value of each table, and everything rolls back.
 */
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  ContentStatus,
  DeliveryStatus,
  EnrollmentStatus,
  Prisma,
  SchoolStatus,
  UserStatus,
} from '../../src/generated/prisma/client.js';
import { AppModule } from '../../src/app.module.js';
import {
  activeDeliverySql,
  activeEnrollmentSql,
  activeSchoolSql,
  activeUserSql,
  servableContentSql,
} from '../../src/entitlement/status-rules.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import {
  createTestClassSection,
  createTestSchool,
  createTestStudent,
} from '../support/factories/fixtures.js';
import { withRollback } from '../support/setup/with-rollback.js';

type Case = {
  table: string;
  fragment: Prisma.Sql;
  // The predicates the fragment replaced, verbatim (cast and uncast forms both occurred in src/).
  literals: Prisma.Sql[];
  statuses: string[];
};

const CONTENT_LITERALS = [
  Prisma.sql`x.status IN ('ACTIVE'::content_status, 'ARCHIVED'::content_status)`,
  Prisma.sql`x.status IN ('ACTIVE', 'ARCHIVED')`,
];

const CASES: Case[] = [
  ...['courses', 'modules', 'lessons'].map((table) => ({
    table,
    fragment: servableContentSql('x'),
    literals: CONTENT_LITERALS,
    statuses: Object.values(ContentStatus),
  })),
  {
    table: 'delivery_enrollments',
    fragment: activeEnrollmentSql('x'),
    literals: [Prisma.sql`x.status = 'ACTIVE'`],
    statuses: Object.values(EnrollmentStatus),
  },
  {
    table: 'deliveries',
    fragment: activeDeliverySql('x'),
    literals: [Prisma.sql`x.status = 'ACTIVE'`],
    statuses: Object.values(DeliveryStatus),
  },
  {
    table: 'schools',
    fragment: activeSchoolSql('x'),
    literals: [Prisma.sql`x.status = 'ACTIVE'`],
    statuses: Object.values(SchoolStatus),
  },
  {
    table: 'users',
    fragment: activeUserSql('x'),
    literals: [Prisma.sql`x."status" = 'ACTIVE'`],
    statuses: Object.values(UserStatus),
  },
];

describe('Shared status rules (database)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  it.each(CASES.map((testCase) => [testCase.table, testCase] as const))(
    '%s: the fragment selects the same rows as the literal it replaced',
    async (_table, { table, fragment, literals, statuses }) => {
      await withRollback(prisma, async (tx) => {
        await seedEveryStatus(tx);
        const from = Prisma.raw(table);

        const seeded = await tx.$queryRaw<{ status: string }[]>(
          Prisma.sql`SELECT DISTINCT x.status::text AS status FROM ${from} x`,
        );
        expect(seeded.map((row) => row.status).sort()).toEqual([...statuses].sort());

        const expected = await selectIds(tx, from, fragment);
        expect(expected.length).toBeGreaterThan(0);
        for (const literal of literals) {
          expect(await selectIds(tx, from, literal)).toEqual(expected);
        }
      });
    },
  );
});

function selectIds(
  tx: Prisma.TransactionClient,
  from: Prisma.Sql,
  predicate: Prisma.Sql,
): Promise<{ id: string }[]> {
  return tx.$queryRaw<{ id: string }[]>(
    Prisma.sql`SELECT x.id::text AS id FROM ${from} x WHERE ${predicate} ORDER BY x.id`,
  );
}

/** Seeds at least one row in every status for schools, users, courses, modules, lessons, deliveries and enrollments. */
async function seedEveryStatus(tx: Prisma.TransactionClient): Promise<void> {
  const school = await createTestSchool(tx, 'Status rules school');
  const inactiveSchool = await createTestSchool(tx, 'Status rules inactive school');
  await tx.school.update({
    where: { id: inactiveSchool.id },
    data: { status: SchoolStatus.INACTIVE },
  });

  const section = await createTestClassSection(tx, school.id, 'Status rules');
  const students = [];
  for (const name of ['active', 'completed', 'removed', 'inactive']) {
    students.push(
      await createTestStudent(tx, school.id, section.id, 'test-hash', `Status rules ${name}`),
    );
  }

  let course = { id: '' };
  for (const status of Object.values(ContentStatus)) {
    const created = await tx.course.create({
      data: { title: `Status rules ${status}`, status },
      select: { id: true },
    });
    if (status === ContentStatus.ACTIVE) {
      course = created;
    }
  }
  for (const [index, status] of Object.values(ContentStatus).entries()) {
    const module = await tx.module.create({
      data: { courseId: course.id, title: `Status rules ${status}`, position: index + 1, status },
      select: { id: true },
    });
    await tx.lesson.create({
      data: {
        moduleId: module.id,
        courseId: course.id,
        title: `Status rules ${status}`,
        position: 1,
        status,
      },
    });
  }

  await tx.$executeRaw`
    INSERT INTO subscriptions
      (id, school_id, course_id, start_date, end_date, max_deliveries, updated_at)
    VALUES
      (gen_random_uuid(), ${school.id}::uuid, ${course.id}::uuid,
       business_today(), business_today(), 2, now())
  `;
  const [delivery, inactiveDelivery] = await Promise.all(
    ['Status rules', 'Status rules inactive'].map((label) =>
      tx.delivery.create({
        data: { schoolId: school.id, courseId: course.id, label, academicYear: '2026-27' },
        select: { id: true },
      }),
    ),
  );
  const [active, completed, removed] = students;
  for (const student of [active!, completed!, removed!]) {
    await tx.deliveryEnrollment.create({
      data: { schoolId: school.id, deliveryId: delivery!.id, studentId: student.id },
    });
  }

  // Leave the non-ACTIVE states only after the ACTIVE-only insert triggers have run.
  for (const [student, status] of [
    [completed!, EnrollmentStatus.COMPLETED],
    [removed!, EnrollmentStatus.REMOVED],
  ] as const) {
    await tx.deliveryEnrollment.updateMany({
      where: { deliveryId: delivery!.id, studentId: student.id },
      data: { status, endedAt: new Date() },
    });
  }
  await tx.delivery.update({
    where: { id: inactiveDelivery!.id },
    data: { status: DeliveryStatus.INACTIVE },
  });
  await tx.user.update({
    where: { id: students[3]!.id },
    data: { status: UserStatus.INACTIVE },
  });
}
