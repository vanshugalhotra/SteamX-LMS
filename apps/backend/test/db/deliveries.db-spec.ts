/**
 * Database rules on delivery teachers and enrollments. The app checks the same things first; these
 * tests prove the database still refuses when a write skips the app. Delivery-row, cap and release
 * triggers are covered in subscription-delivery.db-spec.ts.
 */
import { randomUUID } from 'node:crypto';
import type { Client } from 'pg';
import { connectRawClient } from '../support/raw-sql.js';
import { createRawDbContext, type RawDbContext } from '../support/raw-db-context.js';

type Fixture = {
  schoolId: string;
  sectionId: string;
  subscriptionId: string;
  deliveryId: string;
};

describe('delivery teacher and enrollment database rules', () => {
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

  // -------------------- Factories --------------------

  /** A school with one class section and an ACTIVE delivery under a current subscription. */
  async function createFixture(): Promise<Fixture> {
    const schoolId = await db.createSchool();
    const sectionId = await db.createClassSection(schoolId);
    const courseId = randomUUID();
    const subscriptionId = randomUUID();
    const deliveryId = randomUUID();
    await client.query(
      `INSERT INTO courses (id, title, status, updated_at) VALUES ($1, $2, 'ACTIVE', now())`,
      [courseId, `Course ${courseId}`],
    );
    await client.query(
      `INSERT INTO subscriptions
         (id, school_id, course_id, start_date, end_date, max_deliveries, updated_at)
       VALUES ($1, $2, $3, business_today() - 1, business_today() + 30, 1, now())`,
      [subscriptionId, schoolId, courseId],
    );
    await client.query(
      `INSERT INTO deliveries (id, school_id, course_id, label, academic_year, status, updated_at)
       VALUES ($1, $2, $3, 'Group', '2026-27', 'ACTIVE', now())`,
      [deliveryId, schoolId, courseId],
    );
    return { schoolId, sectionId, subscriptionId, deliveryId };
  }

  async function createTeacher(schoolId: string): Promise<string> {
    const id = await db.createUser({ userType: 'SCHOOL_STAFF', roleKey: 'teacher', schoolId });
    await client.query(
      'INSERT INTO teacher_profiles (user_id, school_id, updated_at) VALUES ($1, $2, now())',
      [id, schoolId],
    );
    return id;
  }

  async function createStudent(schoolId: string, sectionId: string): Promise<string> {
    const id = await db.createUser({ userType: 'STUDENT', roleKey: 'student', schoolId });
    await client.query(
      `INSERT INTO student_profiles (user_id, school_id, class_section_id, updated_at)
       VALUES ($1, $2, $3, now())`,
      [id, schoolId, sectionId],
    );
    return id;
  }

  const insertStint = `INSERT INTO delivery_teachers (id, school_id, delivery_id, teacher_id)
                       VALUES (gen_random_uuid(), $1, $2, $3)`;
  const insertEnrollment = `INSERT INTO delivery_enrollments
                              (id, school_id, delivery_id, student_id, enrolled_by_id)
                            VALUES (gen_random_uuid(), $1, $2, $3, $4)`;

  /** Enrolls a new student and then removes the enrollment. */
  async function createRemovedEnrollment(f: Fixture): Promise<{ id: string; studentId: string }> {
    const studentId = await createStudent(f.schoolId, f.sectionId);
    const result = await client.query<{ id: string }>(
      `INSERT INTO delivery_enrollments (id, school_id, delivery_id, student_id)
       VALUES (gen_random_uuid(), $1, $2, $3) RETURNING id`,
      [f.schoolId, f.deliveryId, studentId],
    );
    const id = db.firstRow(result.rows).id;
    await client.query(
      `UPDATE delivery_enrollments SET status = 'REMOVED', ended_at = now() WHERE id = $1`,
      [id],
    );
    return { id, studentId };
  }

  // -------------------- Teachers --------------------

  it('rejects a second active stint for the same teacher but accepts one after removal', async () => {
    const f = await createFixture();
    const teacherId = await createTeacher(f.schoolId);
    await client.query(insertStint, [f.schoolId, f.deliveryId, teacherId]);

    await db.expectFailure(insertStint, [f.schoolId, f.deliveryId, teacherId], {
      code: '23505',
      constraint: 'delivery_teacher_active_unique',
    });

    await client.query('UPDATE delivery_teachers SET removed_at = now() WHERE teacher_id = $1', [
      teacherId,
    ]);
    await client.query(insertStint, [f.schoolId, f.deliveryId, teacherId]);
    const active = await client.query(
      'SELECT 1 FROM delivery_teachers WHERE teacher_id = $1 AND removed_at IS NULL',
      [teacherId],
    );
    expect(active.rowCount).toBe(1);
  });

  // -------------------- Cross-school rows --------------------

  it('rejects a teacher stint for a teacher from another school', async () => {
    const f = await createFixture();
    const foreignTeacherId = await createTeacher(await db.createSchool());

    await db.expectFailure(insertStint, [f.schoolId, f.deliveryId, foreignTeacherId], {
      code: '23503',
      constraint: 'delivery_teachers_teacher_id_school_id_fkey',
    });
  });

  it('rejects an enrollment for a student from another school', async () => {
    const f = await createFixture();
    const otherSchoolId = await db.createSchool();
    const foreignStudentId = await createStudent(
      otherSchoolId,
      await db.createClassSection(otherSchoolId),
    );

    // The trigger runs before the composite FK and finds no student in the delivery's school.
    await db.expectFailure(insertEnrollment, [f.schoolId, f.deliveryId, foreignStudentId, null], {
      code: '23000',
      message: 'delivery_enrollments require an ACTIVE student',
    });
  });

  it('rejects an enrollment recorded by a staff user of another school', async () => {
    const f = await createFixture();
    const studentId = await createStudent(f.schoolId, f.sectionId);
    const foreignTeacherId = await createTeacher(await db.createSchool());

    await db.expectFailure(
      insertEnrollment,
      [f.schoolId, f.deliveryId, studentId, foreignTeacherId],
      {
        code: '23000',
        message: 'delivery_enrollments.enrolled_by_id must be in school scope',
      },
    );
  });

  // -------------------- Enrollment lifecycle --------------------

  it('lets an ACTIVE enrollment be removed after course access has ended', async () => {
    const f = await createFixture();
    const studentId = await createStudent(f.schoolId, f.sectionId);
    await client.query(insertEnrollment, [f.schoolId, f.deliveryId, studentId, null]);
    await client.query(
      `UPDATE subscriptions SET start_date = business_today() - 2, end_date = business_today() - 1
       WHERE id = $1`,
      [f.subscriptionId],
    );

    const removed = await client.query(
      `UPDATE delivery_enrollments SET status = 'REMOVED', ended_at = now()
       WHERE student_id = $1`,
      [studentId],
    );

    expect(removed.rowCount).toBe(1);
  });

  // Each change updates one row, picked by id from the fixture or the removed student.
  it.each([
    [
      'the student is not ACTIVE',
      `UPDATE users SET status = 'INACTIVE' WHERE id = $1`,
      (_f: Fixture, studentId: string) => studentId,
      'delivery_enrollments require an ACTIVE student',
    ],
    [
      'the delivery is not ACTIVE',
      `UPDATE deliveries SET status = 'INACTIVE' WHERE id = $1`,
      (f: Fixture) => f.deliveryId,
      'delivery_enrollments require an ACTIVE delivery',
    ],
    [
      'course access has ended',
      `UPDATE subscriptions SET start_date = business_today() - 2, end_date = business_today() - 1
       WHERE id = $1`,
      (f: Fixture) => f.subscriptionId,
      'delivery_enrollments require current course access',
    ],
  ])(
    'rejects reactivating a removed enrollment when %s',
    async (_case, changeSql, changedId, message) => {
      const f = await createFixture();
      const enrollment = await createRemovedEnrollment(f);
      await client.query(changeSql, [changedId(f, enrollment.studentId)]);

      await db.expectFailure(
        `UPDATE delivery_enrollments SET status = 'ACTIVE', ended_at = NULL WHERE id = $1`,
        [enrollment.id],
        { code: '23000', message },
      );
    },
  );
});
