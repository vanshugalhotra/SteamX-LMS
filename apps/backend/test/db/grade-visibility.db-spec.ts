/**
 * Proves the two forms of "grade visible to its student" agree: showStudentGrade (mappers) and
 * studentGradeVisibleSql (list and dashboard queries), on every input combination, in real Postgres.
 */
import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Prisma } from '../../src/generated/prisma/client.js';
import { AppModule } from '../../src/app.module.js';
import {
  showStudentGrade,
  studentGradeVisibleSql,
} from '../../src/entitlement/learning-visibility.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';

const NOW = new Date('2026-01-10T12:00:00.000Z');
const DUE_DATES = {
  none: null,
  passed: new Date(NOW.getTime() - 1),
  now: NOW,
  ahead: new Date(NOW.getTime() + 1),
};

const CASES = [null, randomUUID()].flatMap((gradedById) =>
  [true, false].flatMap((allowResubmission) =>
    Object.entries(DUE_DATES).map(([dueLabel, dueAt]) => ({
      name: `graded=${gradedById !== null} resubmit=${allowResubmission} due=${dueLabel}`,
      gradedById,
      allowResubmission,
      dueAt,
    })),
  ),
);

describe('student grade visibility (TS vs SQL)', () => {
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

  it.each(CASES)('agrees when $name', async ({ gradedById, allowResubmission, dueAt }) => {
    const [row] = await prisma.$queryRaw<{ visible: boolean }[]>(Prisma.sql`
      SELECT ${studentGradeVisibleSql('a', 's', NOW)} AS visible
      FROM (SELECT ${allowResubmission}::boolean AS allow_resubmission, ${dueAt}::timestamptz AS due_at) a,
        (SELECT ${gradedById}::uuid AS graded_by_id) s
    `);

    expect(row?.visible).toBe(showStudentGrade({ allowResubmission, dueAt }, { gradedById }, NOW));
  });
});
