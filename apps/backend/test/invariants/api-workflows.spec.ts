import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  assertEveryResponseSafe,
  assertStatus,
  startInvariantApi,
  type InvariantApi,
} from '../support/invariant-api.js';

const TEMP_PASSWORD = 'Temporary workflow password 2026!';

describe('Documented API workflows', () => {
  let api: InvariantApi;

  beforeAll(async () => {
    api = await startInvariantApi();
  });
  afterEach(() => {
    assertEveryResponseSafe(api);
  });
  afterAll(async () => api?.close());

  async function createSchool(admin: string, label: string) {
    const response = await api.send('POST', '/api/v1/schools', {
      cookie: admin,
      body: schoolBody(label),
    });
    assertStatus(response, 201);
    return response.body as { id: string; code: string; name: string };
  }

  async function createSection(admin: string, schoolId: string, className?: string) {
    const response = await api.send('POST', '/api/v1/class-sections', {
      cookie: admin,
      body: { schoolId, className: className ?? `Class ${randomUUID().slice(0, 8)}` },
    });
    assertStatus(response, 201);
    return response.body as { id: string; schoolId: string; className: string };
  }

  async function createTeacher(
    admin: string,
    schoolId: string,
    fields: Record<string, unknown> = {},
  ) {
    const response = await api.send('POST', '/api/v1/users/teachers', {
      cookie: admin,
      body: {
        schoolId,
        name: `Teacher ${randomUUID().slice(0, 8)}`,
        password: TEMP_PASSWORD,
        ...fields,
      },
    });
    assertStatus(response, 201);
    return response.body as {
      id: string;
      steamxId: string;
      name: string;
      schoolId: string;
      email: string | null;
      userType: string;
      mustChangePassword: boolean;
      profile: { primaryAssignment: string | null };
    };
  }

  async function createStudent(admin: string, schoolId: string, classSectionId: string) {
    const response = await api.send('POST', '/api/v1/users/students', {
      cookie: admin,
      body: {
        schoolId,
        classSectionId,
        name: `Student ${randomUUID().slice(0, 8)}`,
        password: TEMP_PASSWORD,
      },
    });
    assertStatus(response, 201);
    return response.body as {
      id: string;
      steamxId: string;
      schoolId: string;
      mustChangePassword: boolean;
      profile: { classSectionId: string; guardianName: string | null };
    };
  }

  async function loginAndChange(
    steamxId: string,
    password = TEMP_PASSWORD,
  ): Promise<{ cookie: string; password: string }> {
    const login = await api.login({ steamxId, password });
    expect(login.response.body.mustChangePassword).toBe(true);
    const newPassword = `Changed ${randomUUID().slice(0, 8)} workflow password 2026!`;
    const changed = await api.send('POST', '/api/v1/auth/change-password', {
      cookie: login.cookie,
      body: { currentPassword: password, newPassword },
    });
    assertStatus(changed, 200);
    expect(changed.body.mustChangePassword).toBe(false);
    return { cookie: cookieFrom(changed), password: newPassword };
  }

  it('creates schools, teachers, and students and completes each first login', async () => {
    const admin = (await api.login()).cookie;
    const schoolA = await createSchool(admin, 'Workflow School A');
    const schoolB = await createSchool(admin, 'Workflow School B');
    const sectionA = await createSection(admin, schoolA.id);
    const sectionB = await createSection(admin, schoolB.id);
    const teacherA = await createTeacher(admin, schoolA.id);
    const teacherB = await createTeacher(admin, schoolB.id);
    const studentA = await createStudent(admin, schoolA.id, sectionA.id);
    const studentB = await createStudent(admin, schoolB.id, sectionB.id);

    for (const user of [teacherA, teacherB, studentA, studentB]) {
      expect(user.mustChangePassword).toBe(true);
      expect(user.steamxId).toMatch(/^[A-Z0-9]{2,12}-[A-Z]{4,8}[0-9]{3}$/);
      const session = await loginAndChange(user.steamxId);
      const me = await api.send('GET', '/api/v1/auth/me', { cookie: session.cookie });
      assertStatus(me, 200);
      expect(me.body.mustChangePassword).toBe(false);
      expect(me.body).not.toHaveProperty('passwordHash');
      assertStatus(
        await api.send('GET', '/api/v1/schools', { cookie: session.cookie }),
        403,
        'PERMISSION_REQUIRED',
      );
    }
  });

  it('checks representative default-role boundaries and authenticated-only access', async () => {
    const admin = (await api.login()).cookie;
    const school = await createSchool(admin, 'Workflow Permission School');
    const section = await createSection(admin, school.id);
    const teacher = await createTeacher(admin, school.id);
    const student = await createStudent(admin, school.id, section.id);
    const teacherSession = await loginAndChange(teacher.steamxId);
    const studentSession = await loginAndChange(student.steamxId);

    for (const session of [teacherSession, studentSession]) {
      assertStatus(await api.send('GET', '/api/v1/auth/me', { cookie: session.cookie }), 200);
      assertStatus(
        await api.send('GET', '/api/v1/schools', { cookie: session.cookie }),
        403,
        'PERMISSION_REQUIRED',
      );
      assertStatus(
        await api.send('GET', '/api/v1/assignments/defaults', { cookie: session.cookie }),
        200,
      );
    }
    assertStatus(
      await api.send('GET', '/api/v1/users', { cookie: teacherSession.cookie }),
      403,
      'PERMISSION_REQUIRED',
    );
    assertStatus(
      await api.send('GET', '/api/v1/users', { cookie: studentSession.cookie }),
      403,
      'PERMISSION_REQUIRED',
    );
    assertStatus(await api.send('GET', '/api/v1/schools', { cookie: admin }), 200);
    assertStatus(await api.send('GET', '/api/v1/users', { cookie: admin }), 200);
  });

  it('handles duplicate submit and corrected retries without partial user data', async () => {
    const admin = (await api.login()).cookie;
    const school = await createSchool(admin, 'Workflow Retry School');
    const codeBody = schoolBody('Duplicate code');
    codeBody.code = school.code;
    assertStatus(
      await api.send('POST', '/api/v1/schools', { cookie: admin, body: codeBody }),
      409,
      'SCHOOL_CODE_EXISTS',
    );
    const correctedSchool = await api.send('POST', '/api/v1/schools', {
      cookie: admin,
      body: schoolBody('Corrected duplicate code'),
    });
    assertStatus(correctedSchool, 201);

    const sectionName = `Retry ${randomUUID().slice(0, 8)}`;
    const sectionBody = { schoolId: school.id, className: sectionName };
    assertStatus(
      await api.send('POST', '/api/v1/class-sections', { cookie: admin, body: sectionBody }),
      201,
    );
    assertStatus(
      await api.send('POST', '/api/v1/class-sections', { cookie: admin, body: sectionBody }),
      409,
      'CLASS_SECTION_EXISTS',
    );
    const correctedSection = await createSection(admin, school.id, `${sectionName} corrected`);
    expect(correctedSection.className).toBe(`${sectionName} corrected`);

    const email = `retry-${randomUUID().slice(0, 8)}@example.com`;
    const owner = await createTeacher(admin, school.id, { email });
    const duplicateEmailName = `Duplicate email retry ${randomUUID().slice(0, 8)}`;
    assertStatus(
      await api.send('POST', '/api/v1/users/teachers', {
        cookie: admin,
        body: {
          schoolId: school.id,
          name: duplicateEmailName,
          password: TEMP_PASSWORD,
          email,
        },
      }),
      409,
      'EMAIL_TAKEN',
    );
    const correctedEmailCreate = await createTeacher(admin, school.id, {
      name: duplicateEmailName,
      email: `corrected-${randomUUID().slice(0, 8)}@example.com`,
    });
    expect(correctedEmailCreate.id).not.toBe(owner.id);

    const invalidCreateName = `Invalid then retry ${randomUUID().slice(0, 8)}`;
    assertStatus(
      await api.send('POST', '/api/v1/users/teachers', {
        cookie: admin,
        body: {
          schoolId: school.id,
          name: invalidCreateName,
          password: TEMP_PASSWORD,
          email: 'not-an-email',
        },
      }),
      400,
      'VALIDATION_ERROR',
    );
    const invalidSearch = await api.send('GET', '/api/v1/users', {
      cookie: admin,
      query: { q: invalidCreateName },
    });
    expect(invalidSearch.body.items).toEqual([]);
    const retry = await createTeacher(admin, school.id, {
      name: invalidCreateName,
      email: `corrected-${randomUUID().slice(0, 8)}@example.com`,
    });
    expect(retry.name).toBe(invalidCreateName);
    expect(retry.id).not.toBe(owner.id);

    const duplicateSubmitName = `Repeated create ${randomUUID().slice(0, 8)}`;
    const duplicateFirst = await createTeacher(admin, school.id, { name: duplicateSubmitName });
    const duplicateSecond = await createTeacher(admin, school.id, { name: duplicateSubmitName });
    expect(duplicateSecond.id).not.toBe(duplicateFirst.id);
    expect(duplicateSecond.steamxId).not.toBe(duplicateFirst.steamxId);
  });
});

function schoolBody(label: string) {
  return {
    code: `W${randomUUID().replaceAll('-', '').slice(0, 5).toUpperCase()}`,
    name: `${label} ${randomUUID().slice(0, 6)}`,
    city: 'Workflow City',
    state: 'Workflow State',
    postalCode: '12345',
    country: 'Test Country',
  };
}

function cookieFrom(response: { headers: Record<string, string | string[] | undefined> }): string {
  const cookie = response.headers['set-cookie'];
  const first = Array.isArray(cookie) ? cookie[0] : cookie;
  if (!first) {
    throw new Error('Password change did not refresh the session cookie.');
  }
  return first.split(';', 1)[0]!;
}
