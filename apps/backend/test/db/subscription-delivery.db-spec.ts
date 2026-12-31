import { randomUUID } from 'node:crypto';
import type { Client } from 'pg';
import { connectRawClient } from '../support/raw-sql.js';
import { createRawDbContext, type RawDbContext } from '../support/raw-db-context.js';

type SubscriptionOptions = {
  startDate?: string;
  endDate?: string;
  maxDeliveries?: number;
};

type LessonCompletionFixtureOptions = {
  lessonStatus?: 'ACTIVE' | 'DRAFT';
  audience?: 'STUDENT' | 'TEACHER_ONLY';
  released?: boolean;
};

describe('subscription and delivery database rules', () => {
  let client: Client;
  let db: RawDbContext;

  beforeEach(async () => {
    client = await connectRawClient();
    await client.query('BEGIN');
    db = createRawDbContext(client);
  });

  afterEach(async () => {
    await client.query('ROLLBACK');
    await client.end();
  });

  async function createCourse(status = 'ACTIVE'): Promise<string> {
    const id = randomUUID();
    await client.query(
      'INSERT INTO courses (id, title, status, updated_at) VALUES ($1, $2, $3, now())',
      [id, `Course ${id}`, status],
    );
    return id;
  }

  async function createSubscription(
    schoolId: string,
    courseId: string,
    options: SubscriptionOptions = {},
  ): Promise<string> {
    const id = randomUUID();
    await client.query(
      `INSERT INTO subscriptions
         (id, school_id, course_id, start_date, end_date, max_deliveries, updated_at)
       VALUES ($1, $2, $3, coalesce($4::date, business_today()),
               coalesce($5::date, business_today()), $6, now())`,
      [
        id,
        schoolId,
        courseId,
        options.startDate ?? null,
        options.endDate ?? null,
        options.maxDeliveries ?? 1,
      ],
    );
    return id;
  }

  async function dateOffset(days: number): Promise<string> {
    const result = await client.query<{ day: string }>(
      'SELECT (business_today() + $1::int)::text AS day',
      [days],
    );
    return result.rows[0]!.day;
  }

  async function createDelivery(
    schoolId: string,
    courseId: string,
    label: string,
    options: { status?: 'ACTIVE' | 'INACTIVE'; academicYear?: string } = {},
  ): Promise<string> {
    const id = randomUUID();
    await client.query(
      `INSERT INTO deliveries
         (id, school_id, course_id, label, academic_year, status, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, now())`,
      [
        id,
        schoolId,
        courseId,
        label,
        options.academicYear ?? '2026-27',
        options.status ?? 'ACTIVE',
      ],
    );
    return id;
  }

  async function expectFailure(
    sql: string,
    values: unknown[],
    code: string,
    constraint: string,
  ): Promise<void> {
    await db.expectFailure(sql, values, { code, constraint });
  }

  async function createStudent(
    schoolId: string,
    classSectionId: string,
    status = 'ACTIVE',
  ): Promise<string> {
    const id = randomUUID();
    await client.query(
      `INSERT INTO users
         (id, steamx_id, name, password_hash, role_id, user_type, school_id, status, updated_at)
       SELECT $1, $2, 'Test Student', 'test-hash', id, 'STUDENT', $3, $4, now()
       FROM roles WHERE key = 'student'`,
      [id, `T${randomUUID().replaceAll('-', '').slice(0, 11).toUpperCase()}`, schoolId, status],
    );
    await client.query(
      `INSERT INTO student_profiles (user_id, school_id, class_section_id, updated_at)
       VALUES ($1, $2, $3, now())`,
      [id, schoolId, classSectionId],
    );
    return id;
  }

  async function createModule(
    courseId: string,
    status: 'ACTIVE' | 'DRAFT' = 'ACTIVE',
    position = 1,
  ): Promise<string> {
    const id = randomUUID();
    await client.query(
      `INSERT INTO modules (id, course_id, title, position, status, updated_at)
       VALUES ($1, $2, 'Test Module', $3, $4, now())`,
      [id, courseId, position, status],
    );
    return id;
  }

  async function createLesson(
    moduleId: string,
    courseId: string,
    options: {
      status?: 'ACTIVE' | 'DRAFT';
      audience?: 'STUDENT' | 'TEACHER_ONLY';
      position?: number;
    } = {},
  ): Promise<string> {
    const id = randomUUID();
    await client.query(
      `INSERT INTO lessons
         (id, module_id, course_id, title, position, status, audience, updated_at)
       VALUES ($1, $2, $3, 'Test Lesson', $4, $5, $6, now())`,
      [
        id,
        moduleId,
        courseId,
        options.position ?? 1,
        options.status ?? 'ACTIVE',
        options.audience ?? 'STUDENT',
      ],
    );
    return id;
  }

  async function createLessonCompletionFixture(
    options: LessonCompletionFixtureOptions = {},
  ): Promise<{
    schoolId: string;
    courseId: string;
    subscriptionId: string;
    deliveryId: string;
    studentId: string;
    lessonId: string;
  }> {
    const schoolId = await db.createSchool();
    const sectionId = await db.createClassSection(schoolId);
    const courseId = await createCourse();
    const subscriptionId = await createSubscription(schoolId, courseId);
    const deliveryId = await createDelivery(schoolId, courseId, 'Lesson delivery');
    const studentId = await createStudent(schoolId, sectionId);
    const moduleId = await createModule(courseId);
    const lessonId = await createLesson(moduleId, courseId, {
      status: options.lessonStatus ?? 'ACTIVE',
      audience: options.audience ?? 'STUDENT',
    });

    await client.query(
      `INSERT INTO delivery_enrollments (id, school_id, delivery_id, student_id)
       VALUES ($1, $2, $3, $4)`,
      [randomUUID(), schoolId, deliveryId, studentId],
    );

    if (options.released ?? true) {
      await client.query(
        `INSERT INTO delivery_lesson_releases
           (delivery_id, lesson_id, school_id, course_id)
         VALUES ($1, $2, $3, $4)`,
        [deliveryId, lessonId, schoolId, courseId],
      );
    }

    return { schoolId, courseId, subscriptionId, deliveryId, studentId, lessonId };
  }

  async function insertLessonCompletion(fixture: {
    schoolId: string;
    courseId: string;
    deliveryId: string;
    studentId: string;
    lessonId: string;
  }): Promise<void> {
    await client.query(
      `INSERT INTO lesson_completions
         (id, school_id, delivery_id, student_id, lesson_id, course_id)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        randomUUID(),
        fixture.schoolId,
        fixture.deliveryId,
        fixture.studentId,
        fixture.lessonId,
        fixture.courseId,
      ],
    );
  }

  it('checks subscription access inclusively by date and isolates schools', async () => {
    const schoolId = await db.createSchool();
    const otherSchoolId = await db.createSchool();
    const courseId = await createCourse();
    await createSubscription(schoolId, courseId, {
      startDate: '2026-01-10',
      endDate: '2026-01-20',
    });

    const result = await client.query(
      `SELECT has_course_access($1, $2, '2026-01-10') AS start_day,
              has_course_access($1, $2, '2026-01-20') AS end_day,
              has_course_access($1, $2, '2026-01-09') AS before_start,
              has_course_access($1, $2, '2026-01-21') AS after_end,
              has_course_access($3, $2, '2026-01-15') AS other_school`,
      [schoolId, courseId, otherSchoolId],
    );

    expect(result.rows[0]).toEqual({
      start_day: true,
      end_day: true,
      before_start: false,
      after_end: false,
      other_school: false,
    });
  });

  it('accepts adjacent terms and the same dates for another school or course', async () => {
    const schoolId = await db.createSchool();
    const otherSchoolId = await db.createSchool();
    const courseId = await createCourse();
    const otherCourseId = await createCourse();
    await createSubscription(schoolId, courseId, {
      startDate: '2026-01-01',
      endDate: '2026-01-10',
    });
    await createSubscription(schoolId, courseId, {
      startDate: '2026-01-11',
      endDate: '2026-01-20',
    });
    await createSubscription(schoolId, otherCourseId, {
      startDate: '2026-01-01',
      endDate: '2026-01-10',
    });
    await createSubscription(otherSchoolId, courseId, {
      startDate: '2026-01-01',
      endDate: '2026-01-10',
    });

    // Runs the deferred exclusion check now instead of at COMMIT.
    await client.query('SET CONSTRAINTS subscriptions_school_course_no_overlap IMMEDIATE');
  });

  // SET CONSTRAINTS ... IMMEDIATE runs the deferred check without committing test rows to the shared database.
  it.each([
    ['inside', '2026-01-03', '2026-01-05'],
    ['sharing the last day', '2026-01-10', '2026-01-15'],
    ['covering', '2025-12-01', '2026-02-01'],
  ])(
    'rejects a term %s an existing term of the same pair, at the deferred check',
    async (_case, startDate, endDate) => {
      const schoolId = await db.createSchool();
      const courseId = await createCourse();
      await createSubscription(schoolId, courseId, {
        startDate: '2026-01-01',
        endDate: '2026-01-10',
      });
      // Deferred: the overlapping insert itself succeeds; the check fires when constraints are checked.
      await createSubscription(schoolId, courseId, { startDate, endDate });

      await expectFailure(
        'SET CONSTRAINTS subscriptions_school_course_no_overlap IMMEDIATE',
        [],
        '23P01',
        'subscriptions_school_course_no_overlap',
      );
    },
  );

  it('rejects invalid subscription date and delivery-cap checks', async () => {
    const schoolId = await db.createSchool();
    const courseId = await createCourse();

    await expectFailure(
      `INSERT INTO subscriptions
         (id, school_id, course_id, start_date, end_date, max_deliveries, updated_at)
       VALUES ($1, $2, $3, '2026-01-02', '2026-01-01', 1, now())`,
      [randomUUID(), schoolId, courseId],
      '23514',
      'subscriptions_end_date_order',
    );
    await expectFailure(
      `INSERT INTO subscriptions
         (id, school_id, course_id, start_date, end_date, max_deliveries, updated_at)
       VALUES ($1, $2, $3, '2026-01-01', '2026-01-02', 0, now())`,
      [randomUUID(), schoolId, courseId],
      '23514',
      'subscriptions_max_deliveries_positive',
    );
  });

  it('protects subscription identity and requires an ACTIVE course', async () => {
    const schoolId = await db.createSchool();
    const otherSchoolId = await db.createSchool();
    const courseId = await createCourse();
    const otherCourseId = await createCourse();
    const subscriptionId = await createSubscription(schoolId, courseId);

    await expectFailure(
      'UPDATE subscriptions SET school_id = $1 WHERE id = $2',
      [otherSchoolId, subscriptionId],
      '23000',
      'trg_subscriptions_immutable_identity',
    );
    await expectFailure(
      'UPDATE subscriptions SET course_id = $1 WHERE id = $2',
      [otherCourseId, subscriptionId],
      '23000',
      'trg_subscriptions_immutable_identity',
    );
    for (const status of ['DRAFT', 'ARCHIVED']) {
      const inactiveCourseId = await createCourse(status);
      await expectFailure(
        `INSERT INTO subscriptions
           (id, school_id, course_id, start_date, end_date, max_deliveries, updated_at)
         VALUES ($1, $2, $3, business_today(), business_today(), 1, now())`,
        [randomUUID(), schoolId, inactiveCourseId],
        '23000',
        'trg_subscriptions_require_active_course',
      );
    }
  });

  it('enforces the delivery limit for inserts, reactivation, and missing subscriptions', async () => {
    const schoolId = await db.createSchool();
    const courseId = await createCourse();
    await createSubscription(schoolId, courseId, { maxDeliveries: 1 });
    await createDelivery(schoolId, courseId, 'Active delivery');

    await expectFailure(
      `INSERT INTO deliveries
         (id, school_id, course_id, label, academic_year, updated_at)
       VALUES ($1, $2, $3, $4, '2026-27', now())`,
      [randomUUID(), schoolId, courseId, 'Second delivery'],
      '23000',
      'trg_deliveries_require_active_subscription',
    );

    const secondCourseId = await createCourse();
    await createSubscription(schoolId, secondCourseId, { maxDeliveries: 1 });
    const firstInactiveDeliveryId = await createDelivery(
      schoolId,
      secondCourseId,
      'Inactive delivery one',
      { status: 'INACTIVE' },
    );
    const secondInactiveDeliveryId = await createDelivery(
      schoolId,
      secondCourseId,
      'Inactive delivery two',
      { status: 'INACTIVE' },
    );
    await client.query(
      `UPDATE deliveries SET status = 'ACTIVE', updated_at = now() WHERE id = $1`,
      [firstInactiveDeliveryId],
    );
    await expectFailure(
      `UPDATE deliveries SET status = 'ACTIVE', updated_at = now()
       WHERE id = $1`,
      [secondInactiveDeliveryId],
      '23000',
      'trg_deliveries_require_active_subscription',
    );

    const noSubscriptionCourseId = await createCourse();
    await expectFailure(
      `INSERT INTO deliveries
         (id, school_id, course_id, label, academic_year, updated_at)
       VALUES ($1, $2, $3, $4, '2026-27', now())`,
      [randomUUID(), schoolId, noSubscriptionCourseId, 'No subscription delivery'],
      '23000',
      'trg_deliveries_require_active_subscription',
    );
  });

  it('serializes concurrent delivery creation for the final subscription slot', async () => {
    const setupClient = await connectRawClient();
    const firstClient = await connectRawClient();
    const secondClient = await connectRawClient();
    const courseId = randomUUID();
    const raceSchoolId = randomUUID();
    const sectionIds = [randomUUID(), randomUUID()];
    const deliveryIds = [randomUUID(), randomUUID()];

    try {
      await setupClient.query(
        `INSERT INTO schools (id, code, name, city, state, postal_code, country, updated_at)
         VALUES ($1, $2, 'Cap Race School', 'Test City', 'State', '00000', 'Country', now())`,
        [raceSchoolId, `R${randomUUID().replaceAll('-', '').slice(0, 11).toUpperCase()}`],
      );

      await setupClient.query(
        `INSERT INTO courses (id, title, status, updated_at)
         VALUES ($1, 'Cap race course', 'ACTIVE', now())`,
        [courseId],
      );
      await setupClient.query(
        `INSERT INTO subscriptions
           (id, school_id, course_id, start_date, end_date, max_deliveries, updated_at)
         VALUES ($1, $2, $3, business_today(), business_today(), 1, now())`,
        [randomUUID(), raceSchoolId, courseId],
      );

      async function attemptDelivery(raceClient: Client, index: number): Promise<boolean> {
        await raceClient.query('BEGIN');
        try {
          await raceClient.query(
            `INSERT INTO deliveries
               (id, school_id, course_id, label, academic_year, updated_at)
             VALUES ($1, $2, $3, $4, '2026-27', now())`,
            [deliveryIds[index], raceSchoolId, courseId, `Race ${sectionIds[index]}`],
          );
          await raceClient.query('COMMIT');
          return true;
        } catch (error) {
          await raceClient.query('ROLLBACK');
          if (error instanceof Error && 'code' in error && error.code === '23000') {
            return false;
          }
          throw error;
        }
      }

      const results = await Promise.all([
        attemptDelivery(firstClient, 0),
        attemptDelivery(secondClient, 1),
      ]);
      expect(results.filter(Boolean)).toHaveLength(1);
    } finally {
      await firstClient.end();
      await secondClient.end();
      const cleanup = await connectRawClient();
      try {
        await cleanup.query('DELETE FROM deliveries WHERE id = ANY($1::uuid[])', [deliveryIds]);
        await cleanup.query('DELETE FROM subscriptions WHERE course_id = $1', [courseId]);
        await cleanup.query('DELETE FROM schools WHERE id = $1', [raceSchoolId]);
        await cleanup.query('DELETE FROM courses WHERE id = $1', [courseId]);
      } finally {
        await cleanup.end();
        await setupClient.end();
      }
    }
  });

  it('rejects lowering a subscription cap below its active delivery count', async () => {
    const schoolId = await db.createSchool();
    const courseId = await createCourse();
    const subscriptionId = await createSubscription(schoolId, courseId, { maxDeliveries: 2 });
    await createDelivery(schoolId, courseId, 'Cap delivery one');
    await createDelivery(schoolId, courseId, 'Cap delivery two');

    await expectFailure(
      'UPDATE subscriptions SET max_deliveries = 1 WHERE id = $1',
      [subscriptionId],
      '23000',
      'trg_subscriptions_guard_max_deliveries',
    );
  });

  it('ignores the delivery cap on upcoming and expired terms', async () => {
    const schoolId = await db.createSchool();
    const courseId = await createCourse();
    await createSubscription(schoolId, courseId, {
      startDate: await dateOffset(-5),
      endDate: await dateOffset(10),
      maxDeliveries: 2,
    });
    await createDelivery(schoolId, courseId, 'Current one');
    await createDelivery(schoolId, courseId, 'Current two');

    const upcomingId = await createSubscription(schoolId, courseId, {
      startDate: await dateOffset(11),
      endDate: await dateOffset(20),
      maxDeliveries: 3,
    });
    const expiredId = await createSubscription(schoolId, courseId, {
      startDate: await dateOffset(-30),
      endDate: await dateOffset(-20),
      maxDeliveries: 5,
    });

    const updated = await client.query(
      'UPDATE subscriptions SET max_deliveries = 1 WHERE id = ANY($1::uuid[])',
      [[upcomingId, expiredId]],
    );
    expect(updated.rowCount).toBe(2);
  });

  it('rejects a new or newly current term below the active delivery count', async () => {
    const schoolId = await db.createSchool();
    const courseId = await createCourse();
    const pastId = await createSubscription(schoolId, courseId, {
      startDate: await dateOffset(-10),
      endDate: await dateOffset(10),
      maxDeliveries: 2,
    });
    await createDelivery(schoolId, courseId, 'Rollover one');
    await createDelivery(schoolId, courseId, 'Rollover two');
    await client.query(
      'UPDATE subscriptions SET end_date = business_today() - 1, max_deliveries = 1 WHERE id = $1',
      [pastId],
    );

    await expectFailure(
      `INSERT INTO subscriptions
         (id, school_id, course_id, start_date, end_date, max_deliveries, updated_at)
       VALUES ($1, $2, $3, business_today(), business_today() + 5, 1, now())`,
      [randomUUID(), schoolId, courseId],
      '23000',
      'trg_subscriptions_guard_max_deliveries',
    );
    await expectFailure(
      'UPDATE subscriptions SET end_date = business_today() + 5 WHERE id = $1',
      [pastId],
      '23000',
      'trg_subscriptions_guard_max_deliveries',
    );
    await createSubscription(schoolId, courseId, {
      startDate: await dateOffset(0),
      endDate: await dateOffset(5),
      maxDeliveries: 2,
    });
  });

  it('lets a current term already over its cap raise the cap or move its end date', async () => {
    const schoolId = await db.createSchool();
    const courseId = await createCourse();
    const subscriptionId = await createSubscription(schoolId, courseId, {
      startDate: await dateOffset(-5),
      endDate: await dateOffset(10),
      maxDeliveries: 3,
    });
    await createDelivery(schoolId, courseId, 'Over cap one');
    await createDelivery(schoolId, courseId, 'Over cap two');
    await createDelivery(schoolId, courseId, 'Over cap three');
    // Simulates a lower-cap term rolling over to current; time can't pass inside a test.
    // Test files run one at a time and the transaction is rolled back, so the lock is local.
    await client.query(
      'ALTER TABLE subscriptions DISABLE TRIGGER trg_subscriptions_guard_max_deliveries',
    );
    await client.query('UPDATE subscriptions SET max_deliveries = 1 WHERE id = $1', [
      subscriptionId,
    ]);
    await client.query(
      'ALTER TABLE subscriptions ENABLE TRIGGER trg_subscriptions_guard_max_deliveries',
    );

    await client.query('UPDATE subscriptions SET max_deliveries = 2 WHERE id = $1', [
      subscriptionId,
    ]);
    await client.query('UPDATE subscriptions SET end_date = business_today() + 1 WHERE id = $1', [
      subscriptionId,
    ]);
  });

  it('protects delivery identity, validates labels, and enforces case-insensitive uniqueness', async () => {
    const schoolId = await db.createSchool();
    const otherSchoolId = await db.createSchool();
    const courseId = await createCourse();
    const otherCourseId = await createCourse();
    await createSubscription(schoolId, courseId, { maxDeliveries: 2 });
    const deliveryId = await createDelivery(schoolId, courseId, 'Original');

    await expectFailure(
      'UPDATE deliveries SET school_id = $1 WHERE id = $2',
      [otherSchoolId, deliveryId],
      '23000',
      'trg_deliveries_immutable_identity',
    );
    await expectFailure(
      'UPDATE deliveries SET course_id = $1 WHERE id = $2',
      [otherCourseId, deliveryId],
      '23000',
      'trg_deliveries_immutable_identity',
    );
    await expectFailure(
      'UPDATE deliveries SET academic_year = $1 WHERE id = $2',
      ['2026-2027', deliveryId],
      '23000',
      'trg_deliveries_immutable_identity',
    );
    await client.query('UPDATE deliveries SET label = $1 WHERE id = $2', ['Renamed', deliveryId]);
    await expectFailure(
      `INSERT INTO deliveries (id, school_id, course_id, label, academic_year, updated_at)
       VALUES ($1, $2, $3, 'rENAMED', '2026-27', now())`,
      [randomUUID(), schoolId, courseId],
      '23505',
      'deliveries_school_course_year_label_uq',
    );
    for (const label of ['', ' ', ' padded ', 'x'.repeat(101)]) {
      await expectFailure(
        `INSERT INTO deliveries (id, school_id, course_id, label, academic_year, updated_at)
         VALUES ($1, $2, $3, $4, '2026-27', now())`,
        [randomUUID(), schoolId, courseId, label],
        '23514',
        'deliveries_label_valid',
      );
    }
    await expectFailure(
      `INSERT INTO deliveries
         (id, school_id, course_id, label, academic_year, updated_at)
       VALUES ($1, $2, $3, 'Bad year', '26-27', now())`,
      [randomUUID(), schoolId, courseId],
      '23514',
      'deliveries_academic_year_fmt',
    );
    await createSubscription(otherSchoolId, courseId);
    await client.query(
      `INSERT INTO deliveries (id, school_id, course_id, label, academic_year, updated_at)
       VALUES ($1, $2, $3, 'Renamed', '2026-27', now())`,
      [randomUUID(), otherSchoolId, courseId],
    );
  });

  it('allows active same-school students from any current class to enroll and reactivate', async () => {
    const schoolId = await db.createSchool();
    const sectionId = await db.createClassSection(schoolId);
    const otherSectionId = await db.createClassSection(schoolId, 'Class 6');
    const courseId = await createCourse();
    await createSubscription(schoolId, courseId);
    const deliveryId = await createDelivery(schoolId, courseId, 'Any class');
    const studentId = await createStudent(schoolId, otherSectionId);

    const firstEnrollmentId = randomUUID();
    await client.query(
      `INSERT INTO delivery_enrollments (id, school_id, delivery_id, student_id)
       VALUES ($1, $2, $3, $4)`,
      [firstEnrollmentId, schoolId, deliveryId, studentId],
    );
    const reactivatingStudentId = await createStudent(schoolId, sectionId);
    const enrollmentId = randomUUID();
    await client.query(
      `INSERT INTO delivery_enrollments
         (id, school_id, delivery_id, student_id, status, enrolled_at, ended_at)
       VALUES ($1, $2, $3, $4, 'COMPLETED', now() - interval '1 day', now())`,
      [enrollmentId, schoolId, deliveryId, reactivatingStudentId],
    );
    await client.query('UPDATE student_profiles SET class_section_id = $1 WHERE user_id = $2', [
      otherSectionId,
      reactivatingStudentId,
    ]);
    await client.query(
      `UPDATE delivery_enrollments
       SET status = 'ACTIVE', ended_at = NULL
       WHERE id = $1`,
      [enrollmentId],
    );
  });

  it('keeps enrollment identity immutable after creation', async () => {
    const schoolId = await db.createSchool();
    const otherSchoolId = await db.createSchool();
    const sectionId = await db.createClassSection(schoolId);
    const courseId = await createCourse();
    await createSubscription(schoolId, courseId, { maxDeliveries: 2 });
    const deliveryId = await createDelivery(schoolId, courseId, 'Identity delivery');
    const secondDeliveryId = await createDelivery(schoolId, courseId, 'Other identity delivery', {
      status: 'INACTIVE',
    });
    const studentId = await createStudent(schoolId, sectionId);
    const otherStudentId = await createStudent(schoolId, sectionId);
    const enrollmentId = randomUUID();
    await client.query(
      `INSERT INTO delivery_enrollments (id, school_id, delivery_id, student_id)
       VALUES ($1, $2, $3, $4)`,
      [enrollmentId, schoolId, deliveryId, studentId],
    );

    await expectFailure(
      'UPDATE delivery_enrollments SET school_id = $1 WHERE id = $2',
      [otherSchoolId, enrollmentId],
      '23000',
      'trg_delivery_enrollments_immutable_identity',
    );
    await expectFailure(
      'UPDATE delivery_enrollments SET delivery_id = $1 WHERE id = $2',
      [secondDeliveryId, enrollmentId],
      '23000',
      'trg_delivery_enrollments_immutable_identity',
    );
    await expectFailure(
      'UPDATE delivery_enrollments SET student_id = $1 WHERE id = $2',
      [otherStudentId, enrollmentId],
      '23000',
      'trg_delivery_enrollments_immutable_identity',
    );
  });

  it('checks release lesson and module eligibility', async () => {
    const schoolId = await db.createSchool();
    const courseId = await createCourse();
    await createSubscription(schoolId, courseId);
    const deliveryId = await createDelivery(schoolId, courseId, 'Release delivery');
    const activeModuleId = await createModule(courseId);
    const draftLessonId = await createLesson(activeModuleId, courseId, {
      status: 'DRAFT',
      position: 1,
    });
    const teacherOnlyLessonId = await createLesson(activeModuleId, courseId, {
      audience: 'TEACHER_ONLY',
      position: 2,
    });
    const validLessonId = await createLesson(activeModuleId, courseId, { position: 3 });
    const nonActiveModuleId = await createModule(courseId, 'DRAFT', 2);
    const nonActiveModuleLessonId = await createLesson(nonActiveModuleId, courseId, {
      status: 'DRAFT',
    });

    for (const lessonId of [draftLessonId, teacherOnlyLessonId, nonActiveModuleLessonId]) {
      await expectFailure(
        `INSERT INTO delivery_lesson_releases
           (delivery_id, lesson_id, school_id, course_id)
         VALUES ($1, $2, $3, $4)`,
        [deliveryId, lessonId, schoolId, courseId],
        '23000',
        'trg_delivery_lesson_releases_validate',
      );
    }
    await client.query(
      `INSERT INTO delivery_lesson_releases
         (delivery_id, lesson_id, school_id, course_id)
       VALUES ($1, $2, $3, $4)`,
      [deliveryId, validLessonId, schoolId, courseId],
    );

    const otherCourseId = await createCourse();
    await createSubscription(schoolId, otherCourseId);
    const otherDeliveryId = await createDelivery(schoolId, otherCourseId, 'Other course delivery', {
      status: 'INACTIVE',
    });
    const otherModuleId = await createModule(otherCourseId);
    const otherLessonId = await createLesson(otherModuleId, otherCourseId);
    const releaseId = {
      deliveryId,
      lessonId: validLessonId,
    };
    const identityUpdates: { sql: string; value: string }[] = [
      { sql: 'school_id = $1', value: await db.createSchool() },
      { sql: 'course_id = $1', value: otherCourseId },
      { sql: 'delivery_id = $1', value: otherDeliveryId },
      { sql: 'lesson_id = $1', value: otherLessonId },
    ];
    for (const { sql, value } of identityUpdates) {
      await expectFailure(
        `UPDATE delivery_lesson_releases SET ${sql}
         WHERE delivery_id = $2 AND lesson_id = $3`,
        [value, releaseId.deliveryId, releaseId.lessonId],
        '23000',
        'trg_delivery_lesson_releases_immutable_identity',
      );
    }
  });

  it('rejects release writes without current course access or an in-scope actor', async () => {
    const expired = await createLessonCompletionFixture();
    await client.query(
      `DELETE FROM delivery_lesson_releases
       WHERE delivery_id = $1 AND lesson_id = $2`,
      [expired.deliveryId, expired.lessonId],
    );
    await client.query(
      `UPDATE subscriptions
       SET start_date = business_today() - 1,
           end_date = business_today() - 1
       WHERE id = $1`,
      [expired.subscriptionId],
    );
    await expectFailure(
      `INSERT INTO delivery_lesson_releases
         (delivery_id, lesson_id, school_id, course_id)
       VALUES ($1, $2, $3, $4)`,
      [expired.deliveryId, expired.lessonId, expired.schoolId, expired.courseId],
      '23000',
      'trg_delivery_lesson_releases_validate',
    );

    const outOfScope = await createLessonCompletionFixture();
    await client.query(
      `DELETE FROM delivery_lesson_releases
       WHERE delivery_id = $1 AND lesson_id = $2`,
      [outOfScope.deliveryId, outOfScope.lessonId],
    );
    const otherSchoolId = await db.createSchool();
    const otherSchoolActorId = await db.createUser({
      userType: 'SCHOOL_STAFF',
      roleKey: 'teacher',
      schoolId: otherSchoolId,
    });
    await expectFailure(
      `INSERT INTO delivery_lesson_releases
         (delivery_id, lesson_id, school_id, course_id, released_by_id)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        outOfScope.deliveryId,
        outOfScope.lessonId,
        outOfScope.schoolId,
        outOfScope.courseId,
        otherSchoolActorId,
      ],
      '23000',
      'trg_delivery_lesson_releases_validate',
    );
  });

  /** taught_by_id stays null unless given. */
  function insertTeaching(
    fixture: { schoolId: string; courseId: string; deliveryId: string; lessonId: string },
    taughtById: string | null = null,
  ): [string, (string | null)[]] {
    return [
      `INSERT INTO delivery_lesson_teachings
         (delivery_id, lesson_id, school_id, course_id, taught_by_id)
       VALUES ($1, $2, $3, $4, $5)`,
      [fixture.deliveryId, fixture.lessonId, fixture.schoolId, fixture.courseId, taughtById],
    ];
  }

  it('accepts an unreleased or teacher-only lesson as taught, and keeps its identity', async () => {
    const unreleased = await createLessonCompletionFixture({ released: false });
    const teacherOnly = await createLessonCompletionFixture({
      released: false,
      audience: 'TEACHER_ONLY',
    });
    await client.query(...insertTeaching(unreleased));
    await client.query(...insertTeaching(teacherOnly));

    for (const column of ['school_id', 'course_id', 'delivery_id', 'lesson_id']) {
      await expectFailure(
        `UPDATE delivery_lesson_teachings SET ${column} = $1
         WHERE delivery_id = $2 AND lesson_id = $3`,
        [randomUUID(), unreleased.deliveryId, unreleased.lessonId],
        '23000',
        'trg_delivery_lesson_teachings_immutable_identity',
      );
    }
  });

  it('rejects a taught mark when the lesson, module, delivery, subscription or actor is not valid', async () => {
    const draftLesson = await createLessonCompletionFixture({
      released: false,
      lessonStatus: 'DRAFT',
    });

    const draftModule = await createLessonCompletionFixture({ released: false });
    const draftModuleId = await createModule(draftModule.courseId, 'DRAFT', 2);
    draftModule.lessonId = await createLesson(draftModuleId, draftModule.courseId, {
      status: 'DRAFT',
    });

    const inactiveDelivery = await createLessonCompletionFixture({ released: false });
    await client.query("UPDATE deliveries SET status = 'INACTIVE' WHERE id = $1", [
      inactiveDelivery.deliveryId,
    ]);

    const expired = await createLessonCompletionFixture({ released: false });
    await client.query(
      `UPDATE subscriptions
       SET start_date = business_today() - 1, end_date = business_today() - 1
       WHERE id = $1`,
      [expired.subscriptionId],
    );

    for (const fixture of [draftLesson, draftModule, inactiveDelivery, expired]) {
      await expectFailure(
        ...insertTeaching(fixture),
        '23000',
        'trg_delivery_lesson_teachings_validate',
      );
    }

    const valid = await createLessonCompletionFixture({ released: false });
    const otherSchoolTeacherId = await db.createUser({
      userType: 'SCHOOL_STAFF',
      roleKey: 'teacher',
      schoolId: await db.createSchool(),
    });
    await expectFailure(
      ...insertTeaching(valid, otherSchoolTeacherId),
      '23000',
      'trg_delivery_lesson_teachings_validate',
    );
  });

  it('accepts a valid lesson completion and an archived lesson released earlier', async () => {
    const validFixture = await createLessonCompletionFixture();
    await insertLessonCompletion(validFixture);

    const archivedFixture = await createLessonCompletionFixture();
    await client.query(`UPDATE lessons SET status = 'ARCHIVED', updated_at = now() WHERE id = $1`, [
      archivedFixture.lessonId,
    ]);
    await insertLessonCompletion(archivedFixture);
  });

  it('rejects completions without an active enrollment, eligible released lesson, or course access', async () => {
    for (const status of ['REMOVED', 'COMPLETED']) {
      const fixture = await createLessonCompletionFixture();
      await client.query(
        `UPDATE delivery_enrollments
         SET status = $1, ended_at = now()
         WHERE delivery_id = $2 AND student_id = $3`,
        [status, fixture.deliveryId, fixture.studentId],
      );
      await expectFailure(
        `INSERT INTO lesson_completions
           (id, school_id, delivery_id, student_id, lesson_id, course_id)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          randomUUID(),
          fixture.schoolId,
          fixture.deliveryId,
          fixture.studentId,
          fixture.lessonId,
          fixture.courseId,
        ],
        '23000',
        'lesson_completions_active_enrollment',
      );
    }

    const unreleasedFixture = await createLessonCompletionFixture({ released: false });
    await expectFailure(
      `INSERT INTO lesson_completions
         (id, school_id, delivery_id, student_id, lesson_id, course_id)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        randomUUID(),
        unreleasedFixture.schoolId,
        unreleasedFixture.deliveryId,
        unreleasedFixture.studentId,
        unreleasedFixture.lessonId,
        unreleasedFixture.courseId,
      ],
      '23000',
      'lesson_completions_released_lesson',
    );

    for (const options of [
      { audience: 'TEACHER_ONLY' as const },
      { lessonStatus: 'DRAFT' as const },
    ]) {
      const fixture = await createLessonCompletionFixture({ ...options, released: false });
      await expectFailure(
        `INSERT INTO lesson_completions
           (id, school_id, delivery_id, student_id, lesson_id, course_id)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          randomUUID(),
          fixture.schoolId,
          fixture.deliveryId,
          fixture.studentId,
          fixture.lessonId,
          fixture.courseId,
        ],
        '23000',
        'lesson_completions_student_lesson',
      );
    }

    const expiredFixture = await createLessonCompletionFixture();
    await client.query(
      `UPDATE subscriptions
       SET start_date = business_today() - 1, end_date = business_today() - 1
       WHERE id = $1`,
      [expiredFixture.subscriptionId],
    );
    await expectFailure(
      `INSERT INTO lesson_completions
         (id, school_id, delivery_id, student_id, lesson_id, course_id)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        randomUUID(),
        expiredFixture.schoolId,
        expiredFixture.deliveryId,
        expiredFixture.studentId,
        expiredFixture.lessonId,
        expiredFixture.courseId,
      ],
      '23000',
      'lesson_completions_course_access',
    );
  });

  it('rejects lesson completion updates and duplicate completions', async () => {
    const fixture = await createLessonCompletionFixture();
    await insertLessonCompletion(fixture);

    await expectFailure(
      'UPDATE lesson_completions SET completed_at = now() WHERE delivery_id = $1',
      [fixture.deliveryId],
      '23000',
      'lesson_completions_insert_only',
    );
    await expectFailure(
      `INSERT INTO lesson_completions
         (id, school_id, delivery_id, student_id, lesson_id, course_id)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        randomUUID(),
        fixture.schoolId,
        fixture.deliveryId,
        fixture.studentId,
        fixture.lessonId,
        fixture.courseId,
      ],
      '23505',
      'lesson_completions_delivery_id_student_id_lesson_id_key',
    );
  });

  it('allows un-releasing a completed lesson and keeps the completion row', async () => {
    const fixture = await createLessonCompletionFixture();
    await insertLessonCompletion(fixture);

    await client.query(
      `DELETE FROM delivery_lesson_releases
       WHERE delivery_id = $1 AND lesson_id = $2`,
      [fixture.deliveryId, fixture.lessonId],
    );
    const result = await client.query(
      `SELECT count(*)::int AS count
       FROM lesson_completions
       WHERE delivery_id = $1 AND student_id = $2 AND lesson_id = $3`,
      [fixture.deliveryId, fixture.studentId, fixture.lessonId],
    );
    expect(result.rows[0]?.count).toBe(1);
  });
});
