/**
 * HTTP behavior of the admin-only subscriptions API on a real database.
 * Each test makes its own course (and school where it changes school status), so tests don't share terms.
 * DB trigger and constraint details live in test/db/subscription-delivery.db-spec.ts; here we check the API outcome.
 */
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import type { Env } from '../../src/config/env.schema.js';
import { ContentStatus, DeliveryStatus, SchoolStatus } from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { MAX_DELIVERIES_PER_SUBSCRIPTION } from '../../src/config/app-constants.js';
import { addDateDays } from '../../src/subscriptions/subscription-rules.js';
import {
  createTestSchool,
  createTwoSchoolFixture,
  type TwoSchoolFixture,
} from '../support/factories/fixtures.js';
import { cleanupFixtures } from '../support/setup/cleanup.js';
import { loginAsCookie } from '../support/login.js';
import { createTestApp } from '../support/create-test-app.js';
import { expectError } from '../support/expect-error.js';

type Pair = { schoolId: string; courseId: string };

type Term = {
  id: string;
  schoolId: string;
  courseId: string;
  startDate: string;
  endDate: string;
  maxDeliveries: number;
  status: string;
  activeDeliveries: number | null;
  nextTerm: { startDate: string; endDate: string } | null;
};

describe('Subscriptions API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let fixture: TwoSchoolFixture;
  let origin: string;
  let adminCookie: string;
  let teacherCookie: string;
  let studentCookie: string;
  let today: string;
  const createdCourseIds: string[] = [];
  const createdSchoolIds: string[] = [];

  beforeAll(async () => {
    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
    origin =
      app.get<ConfigService<Env, true>>(ConfigService).get('CORS_ORIGINS', { infer: true })[0] ??
      '';
    if (!origin) {
      throw new Error('Subscriptions e2e tests require a configured CORS_ORIGINS entry.');
    }
    fixture = await createTwoSchoolFixture(prisma);
    [adminCookie, teacherCookie, studentCookie] = await Promise.all([
      loginAsCookie(app, fixture.admin),
      loginAsCookie(app, fixture.schoolA.teacher),
      loginAsCookie(app, fixture.schoolA.student),
    ]);
    const [row] = await prisma.$queryRaw<{ today: string }[]>`
      SELECT business_today()::text AS today
    `;
    today = row!.today;
  });

  afterAll(async () => {
    if (fixture) {
      const schoolIds = [fixture.schoolA.school.id, fixture.schoolB.school.id, ...createdSchoolIds];
      await prisma.$transaction(async (tx) => {
        await tx.delivery.deleteMany({ where: { schoolId: { in: schoolIds } } });
        await tx.subscription.deleteMany({ where: { schoolId: { in: schoolIds } } });
        await tx.course.deleteMany({ where: { id: { in: createdCourseIds } } });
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
    }
    await app?.close();
  });

  // -------------------- Factories --------------------

  /** Business date `offset` days from today. */
  function day(offset: number): string {
    return addDateDays(today, offset);
  }

  async function newCourse(status: ContentStatus = ContentStatus.ACTIVE): Promise<string> {
    const course = await prisma.course.create({
      data: { title: `Subscription course ${randomUUID()}`, status },
      select: { id: true },
    });
    createdCourseIds.push(course.id);
    return course.id;
  }

  /** A fresh course in school A, or in a new school when the test changes school status. */
  async function newPair(options: { ownSchool?: boolean } = {}): Promise<Pair> {
    let schoolId = fixture.schoolA.school.id;
    if (options.ownSchool) {
      const school = await prisma.$transaction((tx) => createTestSchool(tx, 'Subscription school'));
      createdSchoolIds.push(school.id);
      schoolId = school.id;
    }
    return { schoolId, courseId: await newCourse() };
  }

  function termBody(pair: Pair, from: number, to: number, maxDeliveries = 3) {
    const { schoolId, courseId } = pair;
    return { schoolId, courseId, startDate: day(from), endDate: day(to), maxDeliveries };
  }

  function call(
    method: 'get' | 'post' | 'patch',
    path: string,
    cookie = adminCookie,
    body?: object,
  ) {
    const req = request(app.getHttpServer())
      [method](`/api/v1/subscriptions${path}`)
      .set('Origin', origin)
      .set('Cookie', cookie);
    return body === undefined ? req : req.send(body);
  }

  async function grant(pair: Pair, from: number, to: number, maxDeliveries = 3): Promise<Term> {
    const response = await call('post', '', adminCookie, termBody(pair, from, to, maxDeliveries));
    expect(response.status).toBe(201);
    return response.body as Term;
  }

  async function createActiveDelivery(pair: Pair): Promise<void> {
    await prisma.delivery.create({
      data: {
        ...pair,
        label: `Subscription group ${randomUUID()}`,
        academicYear: '2026-27',
        status: DeliveryStatus.ACTIVE,
      },
    });
  }

  /** Stored terms for the pair, oldest first, as comparable plain values. */
  async function storedTerms(pair: Pair) {
    const rows = await prisma.subscription.findMany({
      where: pair,
      orderBy: { startDate: 'asc' },
      select: { id: true, startDate: true, endDate: true, maxDeliveries: true },
    });
    return rows.map((row) => ({
      ...row,
      startDate: row.startDate.toISOString().slice(0, 10),
      endDate: row.endDate.toISOString().slice(0, 10),
    }));
  }

  async function hasCourseAccessToday(pair: Pair): Promise<boolean> {
    const [row] = await prisma.$queryRaw<{ access: boolean }[]>`
      SELECT has_course_access(${pair.schoolId}::uuid, ${pair.courseId}::uuid, business_today()) AS access
    `;
    return row!.access;
  }

  // -------------------- Access control --------------------

  it.each([
    ['POST /subscriptions', 'post', ''],
    ['GET /subscriptions', 'get', ''],
    ['GET /subscriptions/:id', 'get', '/:id'],
    ['PATCH /subscriptions/:id', 'patch', '/:id'],
    ['POST /subscriptions/:id/revoke', 'post', '/:id/revoke'],
    ['POST /subscriptions/:id/renew', 'post', '/:id/renew'],
  ] as const)(
    '%s returns 401 without a session and 403 to teachers and students',
    async (_route, method, path) => {
      // An unknown id proves 403 is decided before the record lookup (order 401, 403, 404).
      const url = path.replace(':id', randomUUID());
      const body = method === 'get' ? undefined : {};

      expect((await call(method, url, '', body)).status).toBe(401);
      expectError(await call(method, url, teacherCookie, body), 403, 'PERMISSION_REQUIRED');
      expectError(await call(method, url, studentCookie, body), 403, 'PERMISSION_REQUIRED');
    },
  );

  // -------------------- Grant --------------------

  it('grants a current term and returns its derived fields', async () => {
    const pair = await newPair();

    const term = await grant(pair, 0, 2);

    expect(term).toMatchObject({
      ...pair,
      schoolName: fixture.schoolA.school.name,
      courseTitle: expect.stringContaining('Subscription course'),
      startDate: today,
      endDate: day(2),
      maxDeliveries: 3,
      status: 'ACTIVE',
      activeDeliveries: 0,
      nextTerm: null,
    });
    expect(await hasCourseAccessToday(pair)).toBe(true);
  });

  it.each([
    ['schoolId', 'School not found'],
    ['courseId', 'Course not found'],
  ] as const)(
    'rejects a grant for an unknown %s with 404 naming the field',
    async (field, error) => {
      const pair = await newPair();

      const response = await call('post', '', adminCookie, {
        ...termBody(pair, 0, 5),
        [field]: randomUUID(),
      });

      expectError(response, 404, 'NOT_FOUND');
      expect(response.body.details).toEqual([{ field, errors: [error] }]);
    },
  );

  // A grant, a renew and a later PATCH endDate all extend access, so all must refuse an inactive school or course.
  describe.each([
    ['grant', (term: Term) => call('post', '', adminCookie, termBody(term, 1, 30))],
    ['renew', (term: Term) => call('post', `/${term.id}/renew`, adminCookie, { endDate: day(30) })],
    [
      'PATCH extending endDate',
      (term: Term) => call('patch', `/${term.id}`, adminCookie, { endDate: day(30) }),
    ],
  ])('%s', (_path, extendAccess) => {
    it.each([
      [
        'course is ARCHIVED',
        'COURSE_NOT_ACTIVE',
        (pair: Pair) =>
          prisma.course.update({
            where: { id: pair.courseId },
            data: { status: ContentStatus.ARCHIVED },
          }),
      ],
      [
        'school is INACTIVE',
        'SCHOOL_INACTIVE',
        (pair: Pair) =>
          prisma.school.update({
            where: { id: pair.schoolId },
            data: { status: SchoolStatus.INACTIVE },
          }),
      ],
    ])('is rejected when the %s and writes nothing', async (_blocker, code, deactivate) => {
      const pair = await newPair({ ownSchool: true });
      const expired = await grant(pair, -10, -5);
      await deactivate(pair);
      const before = await storedTerms(pair);

      expectError(await extendAccess(expired), 409, code);

      expect(await storedTerms(pair)).toEqual(before);
    });
  });

  it('rejects a grant for a DRAFT course', async () => {
    const pair = {
      schoolId: fixture.schoolA.school.id,
      courseId: await newCourse(ContentStatus.DRAFT),
    };

    expectError(
      await call('post', '', adminCookie, termBody(pair, 0, 5)),
      409,
      'COURSE_NOT_ACTIVE',
    );
    expect(await storedTerms(pair)).toEqual([]);
  });

  it('allows a PATCH that moves endDate earlier when the course is ARCHIVED', async () => {
    const pair = await newPair();
    const expired = await grant(pair, -10, -5);
    await prisma.course.update({
      where: { id: pair.courseId },
      data: { status: ContentStatus.ARCHIVED },
    });

    const response = await call('patch', `/${expired.id}`, adminCookie, { endDate: day(-6) });

    expect(response.status).toBe(200);
    expect(response.body.endDate).toBe(day(-6));
  });

  // -------------------- Overlap, retries and races --------------------

  it.each([
    ['grant', (current: Term) => call('post', '', adminCookie, termBody(current, 5, 6))],
    [
      'PATCH endDate',
      (current: Term) => call('patch', `/${current.id}`, adminCookie, { endDate: day(4) }),
    ],
    [
      'renew',
      (current: Term) => call('post', `/${current.id}/renew`, adminCookie, { endDate: day(6) }),
    ],
  ])('rejects a %s that would overlap another term of the pair', async (_path, overlap) => {
    const pair = await newPair();
    const current = await grant(pair, 0, 2);
    await grant(pair, 4, 8);
    const before = await storedTerms(pair);

    expectError(await overlap(current), 409, 'SUBSCRIPTION_OVERLAP');

    expect(await storedTerms(pair)).toEqual(before);
  });

  it.each([
    ['grant', (source: Term) => call('post', '', adminCookie, termBody(source, 1, 20))],
    [
      'renew',
      (source: Term) => call('post', `/${source.id}/renew`, adminCookie, { endDate: day(20) }),
    ],
  ])('answers a repeated %s with 409 and creates one term', async (_path, send) => {
    const pair = await newPair();
    const source = await grant(pair, -5, 0);

    expect((await send(source)).status).toBe(201);
    expectError(await send(source), 409, 'SUBSCRIPTION_OVERLAP');

    expect(await storedTerms(pair)).toHaveLength(2);
  });

  // Overlapping inserts used to deadlock in the deferred no-overlap check (500); grants are now serialized.
  it.each([
    [
      'grant',
      async (pair: Pair) => {
        const body = termBody(pair, 0, 10);
        return () => call('post', '', adminCookie, body);
      },
      1,
    ],
    [
      'renew',
      async (pair: Pair) => {
        const source = await grant(pair, -5, 0);
        return () => call('post', `/${source.id}/renew`, adminCookie, { endDate: day(20) });
      },
      2,
    ],
  ] as const)(
    'creates one term when the same %s is sent twice at once',
    async (_case, prepare, expectedTerms) => {
      const pair = await newPair();
      const send = await prepare(pair);

      const responses = await Promise.all([send(), send()]);

      expect(responses.map((response) => response.status).sort((a, b) => a - b)).toEqual([
        201, 409,
      ]);
      const conflict = responses.find((response) => response.status === 409)!;
      expectError(conflict, 409, 'SUBSCRIPTION_OVERLAP');
      expect(await storedTerms(pair)).toHaveLength(expectedTerms);
    },
  );

  // -------------------- Input validation --------------------

  it.each([
    [
      'grant with endDate before startDate',
      'SUBSCRIPTION_INVALID_DATE_RANGE',
      (term: Term) => call('post', '', adminCookie, termBody(term, 20, 15)),
    ],
    [
      'grant with a datetime instead of a date',
      'VALIDATION_ERROR',
      (term: Term) =>
        call('post', '', adminCookie, {
          ...termBody(term, 20, 25),
          startDate: `${day(20)}T00:00:00.000Z`,
        }),
    ],
    [
      'grant with maxDeliveries 0',
      'VALIDATION_ERROR',
      (term: Term) => call('post', '', adminCookie, termBody(term, 20, 25, 0)),
    ],
    [
      // Above the INTEGER column range: this used to reach Postgres and return 500.
      'grant with maxDeliveries beyond the integer range',
      'VALIDATION_ERROR',
      (term: Term) => call('post', '', adminCookie, termBody(term, 20, 25, 3_000_000_000)),
    ],
    [
      'PATCH with endDate before startDate',
      'SUBSCRIPTION_INVALID_DATE_RANGE',
      (term: Term) => call('patch', `/${term.id}`, adminCookie, { endDate: day(-1) }),
    ],
    [
      'PATCH with an empty body',
      'EMPTY_UPDATE',
      (term: Term) => call('patch', `/${term.id}`, adminCookie, {}),
    ],
    [
      'PATCH changing startDate',
      'VALIDATION_ERROR',
      (term: Term) =>
        call('patch', `/${term.id}`, adminCookie, { maxDeliveries: 4, startDate: day(-1) }),
    ],
    [
      'PATCH with endDate null',
      'VALIDATION_ERROR',
      (term: Term) => call('patch', `/${term.id}`, adminCookie, { endDate: null }),
    ],
    [
      'PATCH with maxDeliveries null',
      'VALIDATION_ERROR',
      (term: Term) => call('patch', `/${term.id}`, adminCookie, { maxDeliveries: null }),
    ],
    [
      'PATCH with maxDeliveries above the cap',
      'VALIDATION_ERROR',
      (term: Term) =>
        call('patch', `/${term.id}`, adminCookie, {
          maxDeliveries: MAX_DELIVERIES_PER_SUBSCRIPTION + 1,
        }),
    ],
    [
      'renew with endDate before the default start',
      'SUBSCRIPTION_INVALID_DATE_RANGE',
      (term: Term) => call('post', `/${term.id}/renew`, adminCookie, { endDate: day(5) }),
    ],
    [
      'renew with startDate null',
      'VALIDATION_ERROR',
      (term: Term) =>
        call('post', `/${term.id}/renew`, adminCookie, { startDate: null, endDate: day(30) }),
    ],
    [
      'renew with maxDeliveries null',
      'VALIDATION_ERROR',
      (term: Term) =>
        call('post', `/${term.id}/renew`, adminCookie, { maxDeliveries: null, endDate: day(30) }),
    ],
    [
      'renew with maxDeliveries above the cap',
      'VALIDATION_ERROR',
      (term: Term) =>
        call('post', `/${term.id}/renew`, adminCookie, {
          maxDeliveries: MAX_DELIVERIES_PER_SUBSCRIPTION + 1,
          endDate: day(30),
        }),
    ],
  ])('rejects a %s with 400 %s and writes nothing', async (_case, code, send) => {
    const pair = await newPair();
    const term = await grant(pair, 0, 10);
    const before = await storedTerms(pair);

    expectError(await send(term), 400, code);

    expect(await storedTerms(pair)).toEqual(before);
  });

  it.each([
    ['GET', 'get', ''],
    ['PATCH', 'patch', ''],
    ['revoke', 'post', '/revoke'],
    ['renew', 'post', '/renew'],
  ] as const)('%s on an unknown subscription id returns 404', async (_route, method, suffix) => {
    const body = method === 'patch' ? { maxDeliveries: 2 } : { endDate: day(30) };

    const response = await call(
      method,
      `/${randomUUID()}${suffix}`,
      adminCookie,
      method === 'get' ? undefined : body,
    );

    expectError(response, 404, 'SUBSCRIPTION_NOT_FOUND');
  });

  // -------------------- List --------------------

  async function grantPastCurrentAndUpcoming(pair: Pair) {
    const expired = await grant(pair, -10, -5);
    const active = await grant(pair, -4, 4);
    const upcoming = await grant(pair, 5, 10);
    return { expired, active, upcoming };
  }

  it.each(['UPCOMING', 'ACTIVE', 'EXPIRED'] as const)(
    'lists only %s terms when filtered by that status',
    async (status) => {
      const pair = await newPair();
      const terms = await grantPastCurrentAndUpcoming(pair);
      const expected = { UPCOMING: terms.upcoming, ACTIVE: terms.active, EXPIRED: terms.expired }[
        status
      ];

      const response = await call('get', '', adminCookie).query({
        courseId: pair.courseId,
        status,
      });

      expect(response.status).toBe(200);
      expect(response.body.items.map((item: Term) => item.id)).toEqual([expected.id]);
    },
  );

  it('filters by school and course and pages newest start date first', async () => {
    const pair = await newPair();
    const { expired, active, upcoming } = await grantPastCurrentAndUpcoming(pair);
    const otherSchool = await grant({ ...pair, schoolId: fixture.schoolB.school.id }, 0, 2);
    const query = { schoolId: pair.schoolId, courseId: pair.courseId, limit: 2 };

    const pageOne = await call('get', '', adminCookie).query({ ...query, page: 1 });
    const pageTwo = await call('get', '', adminCookie).query({ ...query, page: 2 });
    const bySchoolB = await call('get', '', adminCookie).query({
      schoolId: fixture.schoolB.school.id,
      courseId: pair.courseId,
    });

    expect(pageOne.body).toMatchObject({ total: 3, page: 1, limit: 2 });
    expect(pageOne.body.items.map((item: Term) => item.id)).toEqual([upcoming.id, active.id]);
    expect(pageTwo.body.items.map((item: Term) => item.id)).toEqual([expired.id]);
    expect(bySchoolB.body.items.map((item: Term) => item.id)).toEqual([otherSchool.id]);
  });

  it('reports activeDeliveries only on the current term', async () => {
    const pair = await newPair();
    await grantPastCurrentAndUpcoming(pair);
    await createActiveDelivery(pair);

    const response = await call('get', '', adminCookie).query({ courseId: pair.courseId });

    expect(response.body.items.map((item: Term) => [item.status, item.activeDeliveries])).toEqual([
      ['UPCOMING', null],
      ['ACTIVE', 1],
      ['EXPIRED', null],
    ]);
  });

  it('reports the following term of the same school and course, with or without a gap', async () => {
    const pair = await newPair();
    const current = await grant(pair, -5, 5);
    // Granted out of order, so the result can't depend on insertion order.
    const afterGap = await grant(pair, 40, 50);
    const adjacent = await grant(pair, 6, 20);
    await grant({ ...pair, schoolId: fixture.schoolB.school.id }, 60, 70);
    await grant({ ...pair, courseId: await newCourse() }, 60, 70);
    const term = ({ startDate, endDate }: Term) => ({ startDate, endDate });

    const list = await call('get', '', adminCookie).query({
      schoolId: pair.schoolId,
      courseId: pair.courseId,
    });
    // One row per page: the next term must not depend on being on the same page.
    const lastPage = await call('get', '', adminCookie).query({
      schoolId: pair.schoolId,
      courseId: pair.courseId,
      limit: 1,
      page: 3,
    });
    const single = await call('get', `/${current.id}`);

    expect(list.body.items.map((item: Term) => [item.id, item.nextTerm])).toEqual([
      [afterGap.id, null],
      [adjacent.id, term(afterGap)],
      [current.id, term(adjacent)],
    ]);
    expect(lastPage.body.items[0]).toMatchObject({ id: current.id, nextTerm: term(adjacent) });
    expect(single.body.nextTerm).toEqual(term(adjacent));
  });

  // -------------------- Update --------------------

  it('updates endDate and maxDeliveries of a term', async () => {
    const pair = await newPair();
    const term = await grant(pair, 0, 10, 2);

    const response = await call('patch', `/${term.id}`, adminCookie, {
      endDate: day(11),
      maxDeliveries: 5,
    });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      id: term.id,
      startDate: today,
      endDate: day(11),
      maxDeliveries: 5,
    });
    const fetched = await call('get', `/${term.id}`);
    expect(fetched.body).toMatchObject({ endDate: day(11), maxDeliveries: 5 });
  });

  it('rejects lowering the current term cap below its active deliveries', async () => {
    const pair = await newPair();
    const term = await grant(pair, 0, 10, 2);
    await createActiveDelivery(pair);
    await createActiveDelivery(pair);

    expectError(
      await call('patch', `/${term.id}`, adminCookie, { maxDeliveries: 1 }),
      409,
      'DELIVERY_CAP_BELOW_ACTIVE',
    );

    expect((await storedTerms(pair))[0]?.maxDeliveries).toBe(2);
  });

  // -------------------- Revoke --------------------

  it.each([
    ['starts later', 2, 5],
    ['starts today', 0, 5],
  ])('deletes a term that %s when revoked', async (_case, from, to) => {
    const pair = await newPair();
    const term = await grant(pair, from, to);

    expect((await call('post', `/${term.id}/revoke`)).status).toBe(204);

    expect(await storedTerms(pair)).toEqual([]);
  });

  it('ends a started term yesterday when revoked, so the school loses access today', async () => {
    const pair = await newPair();
    const term = await grant(pair, -2, 5);

    expect((await call('post', `/${term.id}/revoke`)).status).toBe(204);

    const fetched = await call('get', `/${term.id}`);
    expect(fetched.body).toMatchObject({ startDate: day(-2), endDate: day(-1), status: 'EXPIRED' });
    expect(await hasCourseAccessToday(pair)).toBe(false);
  });

  it('rejects revoking a term that already ended and leaves it unchanged', async () => {
    const pair = await newPair();
    const term = await grant(pair, -10, -5);

    expectError(await call('post', `/${term.id}/revoke`), 409, 'SUBSCRIPTION_ALREADY_ENDED');

    expect((await storedTerms(pair))[0]?.endDate).toBe(day(-5));
  });

  // -------------------- Renew --------------------

  it('renews from the day after the source ends, keeps its cap and leaves the source unchanged', async () => {
    const pair = await newPair();
    const source = await grant(pair, -5, -1, 4);

    const response = await call('post', `/${source.id}/renew`, adminCookie, { endDate: day(20) });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      ...pair,
      startDate: today,
      endDate: day(20),
      maxDeliveries: 4,
      status: 'ACTIVE',
    });
    expect(response.body.id).not.toBe(source.id);
    expect((await storedTerms(pair))[0]).toMatchObject({ id: source.id, endDate: day(-1) });
    expect(await hasCourseAccessToday(pair)).toBe(true);
  });

  it('renews with an explicit startDate and maxDeliveries', async () => {
    const pair = await newPair();
    const source = await grant(pair, -5, -1);

    const response = await call('post', `/${source.id}/renew`, adminCookie, {
      startDate: day(10),
      endDate: day(20),
      maxDeliveries: 8,
    });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      startDate: day(10),
      endDate: day(20),
      maxDeliveries: 8,
      status: 'UPCOMING',
    });
  });
});
