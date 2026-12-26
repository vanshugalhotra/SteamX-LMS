import {
  ConflictException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  INestApplication,
  Module,
  Post,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { IsEmail, IsString } from 'class-validator';
import { randomUUID } from 'node:crypto';
import { Writable } from 'node:stream';
import { App } from 'supertest/types.js';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/configure-app.js';
import { Public } from '../../src/auth/decorators/public.decorator.js';
import { AuthenticatedOnly } from '../../src/auth/decorators/authenticated-only.decorator.js';
import { ContentStatus } from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { createTwoSchoolFixture, TENANCY_TEST_PASSWORD } from '../support/factories/fixtures.js';
import { loginAsCookie } from '../support/login.js';
import { cleanupFixtures } from '../support/setup/cleanup.js';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../src/config/env.schema.js';
import { PINO_HTTP_STREAM, setPinoHttpStreamForTests } from '../../src/logging/logging.module.js';
import { buildPinoHttpOptions } from '../../src/logging/logging.module.js';
import pino from 'pino';
import { vi } from 'vitest';

// ConfigModule reads LOG_LEVEL when AppModule is imported, and .env.test sets it to silent. Without
// this hoisted override the capture stream stays empty and every "not logged" assertion passes vacuously.
const previousLogLevel = vi.hoisted(() => {
  const previous = process.env.LOG_LEVEL;
  process.env.LOG_LEVEL = 'trace';
  return previous;
});

class LoggingValidationBody {
  @IsString()
  password!: string;

  @IsEmail()
  email!: string;
}

@Controller('test-logging')
class LoggingTestController {
  @AuthenticatedOnly()
  @Get('forbidden')
  forbidden(): never {
    throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Test forbidden' });
  }

  @Public()
  @Get('conflict')
  conflict(): never {
    throw new ConflictException({ code: 'TEST_CONFLICT', message: 'Test conflict' });
  }

  @Public()
  @Get('forced-500')
  forced500(): never {
    throw new Error(
      'Fake upload failed https://media.example.test/file?X-Amz-Signature=fake-signature-value',
    );
  }

  @Public()
  @Post('validation')
  validation(@Body() body: LoggingValidationBody): LoggingValidationBody {
    return body;
  }
}

@Module({
  imports: [AppModule],
  controllers: [LoggingTestController],
})
class LoggingTestModule {}

describe('Request logging (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let fixture: Awaited<ReturnType<typeof createTwoSchoolFixture>>;
  let origin: string;
  let streamChunks: string[];
  let stream: Writable;
  let adminCookie: string;
  let studentCookie: string;

  beforeAll(async () => {
    streamChunks = [];
    stream = new Writable({
      write(chunk, _encoding, callback) {
        streamChunks.push(chunk.toString());
        callback();
      },
    });
    setPinoHttpStreamForTests(stream);
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [LoggingTestModule],
    })
      .overrideProvider(PINO_HTTP_STREAM)
      .useValue(stream)
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();

    prisma = app.get(PrismaService);
    const config = app.get<ConfigService<Env, true>>(ConfigService);
    origin = config.get('CORS_ORIGINS', { infer: true })[0] ?? '';
    fixture = await createTwoSchoolFixture(prisma);
    adminCookie = await loginAsCookie(app, fixture.admin);
    studentCookie = await loginAsCookie(app, fixture.schoolA.student);
  });

  it('reuses a valid request ID and returns it in the response', () => {
    const requestId = 'a84f4a1f-746d-4e64-9841-c99d5d6ced31';

    return request(app.getHttpServer())
      .get('/api/v1/not-found')
      .set('X-Request-Id', requestId)
      .expect(404)
      .expect('X-Request-Id', requestId);
  });

  it('generates a UUID when the incoming request ID is invalid', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/not-found')
      .set('X-Request-Id', 'untrusted-value')
      .expect(404);

    expect(response.headers['x-request-id']).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
  });

  it('writes safe, correlated JSON lines for real requests', async () => {
    const ids = {
      loginSuccess: '10000000-0000-4000-8000-000000000001',
      loginFailure: '10000000-0000-4000-8000-000000000002',
      search: '10000000-0000-4000-8000-000000000003',
      forbidden: '10000000-0000-4000-8000-000000000004',
      notFound: '10000000-0000-4000-8000-000000000005',
      conflict: '10000000-0000-4000-8000-000000000006',
      validation: '10000000-0000-4000-8000-000000000007',
      forced500: '10000000-0000-4000-8000-000000000008',
      health: '10000000-0000-4000-8000-000000000009',
    };
    const wrongPassword = 'wrong-password-must-not-leak';
    const validationPassword = 'validation-password-must-not-leak';
    const emailQuery = 'person@example.test';
    const validationEmail = 'not-an-email';

    const loginSuccess = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .set('X-Request-Id', ids.loginSuccess)
      .send({ steamxId: fixture.admin.steamxId, password: TENANCY_TEST_PASSWORD })
      .expect(200);
    const setCookie = loginSuccess.headers['set-cookie']?.[0] ?? '';
    const cookieValue = setCookie.split(';')[0] ?? '';

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .set('X-Request-Id', ids.loginFailure)
      .send({ steamxId: fixture.admin.steamxId, password: wrongPassword })
      .expect(401);

    await request(app.getHttpServer())
      .get(`/api/v1/users?q=${encodeURIComponent(emailQuery)}`)
      .set('Origin', origin)
      .set('Cookie', adminCookie)
      .set('X-Request-Id', ids.search)
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/test-logging/forbidden')
      .set('Origin', origin)
      .set('Cookie', studentCookie)
      .set('X-Request-Id', ids.forbidden)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/not-found')
      .set('Origin', origin)
      .set('X-Request-Id', ids.notFound)
      .expect(404);

    await request(app.getHttpServer())
      .get('/api/v1/test-logging/conflict')
      .set('X-Request-Id', ids.conflict)
      .expect(409);

    await request(app.getHttpServer())
      .post('/api/v1/test-logging/validation')
      .set('Origin', origin)
      .set('X-Request-Id', ids.validation)
      .send({ password: validationPassword, email: validationEmail })
      .expect(400);

    await request(app.getHttpServer())
      .get('/api/v1/test-logging/forced-500')
      .set('X-Request-Id', ids.forced500)
      .expect(500);

    await request(app.getHttpServer())
      .get('/health/ready')
      .set('X-Request-Id', ids.health)
      .expect(200);

    await new Promise((resolve) => setTimeout(resolve, 25));

    const lines = streamChunks
      .join('')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .map((line) => JSON.parse(line) as Record<string, unknown>);

    expect(lines.length).toBeGreaterThan(0);
    const serialized = JSON.stringify(lines);
    expect(serialized).not.toContain(TENANCY_TEST_PASSWORD);
    expect(serialized).not.toContain(wrongPassword);
    expect(serialized).not.toContain(validationPassword);
    expect(serialized).not.toContain(cookieValue);
    expect(serialized).not.toContain(setCookie);
    expect(serialized).not.toContain(emailQuery);
    expect(serialized).not.toContain(validationEmail);
    expect(serialized).not.toContain('fake-signature-value');

    const directChunks: string[] = [];
    const directStream = new Writable({
      write(chunk, _encoding, callback) {
        directChunks.push(chunk.toString());
        callback();
      },
    });
    const directConfig = new ConfigService<Env, true>({
      NODE_ENV: 'test',
      GIT_SHA: 'test-sha',
      LOG_LEVEL: 'trace',
    } as unknown as Env);
    const directLogger = pino(buildPinoHttpOptions(directConfig), directStream);

    directLogger.warn(
      {
        requestId: ids.notFound,
        method: 'GET',
        route: '/api/v1/not-found',
        statusCode: 404,
        errorCode: 'NOT_FOUND',
        ip: '127.0.0.1',
      },
      'Request completed',
    );
    directLogger.error(
      {
        err: new Error('https://media.example.test/file?X-Amz-Signature=fake-signature-value'),
        requestId: ids.forced500,
        code: 'INTERNAL_ERROR',
        statusCode: 500,
      },
      'Unhandled request error',
    );
    directLogger.info(
      {
        requestId: ids.loginSuccess,
        userId: fixture.admin.id,
        role: 'admin',
        schoolId: null,
      },
      'Login successful',
    );
    directLogger.info(
      { requestId: ids.loginSuccess, userId: fixture.admin.id },
      'Password change successful',
    );
    directLogger.info(
      {
        requestId: '20000000-0000-4000-8000-000000000001',
        assignmentId: '30000000-0000-4000-8000-000000000001',
        deliveryId: '40000000-0000-4000-8000-000000000001',
        submissionId: '50000000-0000-4000-8000-000000000001',
        fileCount: 2,
      },
      'Submission created',
    );
    directLogger.info(
      {
        requestId: '20000000-0000-4000-8000-000000000003',
        assignmentId: '30000000-0000-4000-8000-000000000003',
        deliveryId: '40000000-0000-4000-8000-000000000003',
        submissionId: '50000000-0000-4000-8000-000000000003',
        fileCount: 1,
      },
      'Submission resubmitted',
    );
    directLogger.info(
      {
        requestId: '20000000-0000-4000-8000-000000000002',
        submissionId: '50000000-0000-4000-8000-000000000002',
        assignmentId: '30000000-0000-4000-8000-000000000002',
        deliveryId: '40000000-0000-4000-8000-000000000002',
        actorId: fixture.schoolA.teacher.id,
      },
      'Submission graded',
    );

    await new Promise((resolve) => setTimeout(resolve, 25));
    const directLines = directChunks
      .join('')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .map((line) => JSON.parse(line) as Record<string, unknown>);

    expect(directLines).toHaveLength(7);
    expect(directLines.every((line) => typeof line.requestId === 'string')).toBe(true);
    expect(directLines.find((line) => line.statusCode === 404)).toMatchObject({
      level: 'warn',
      errorCode: 'NOT_FOUND',
      requestId: ids.notFound,
    });
    const direct500 = directLines.find((line) => line.statusCode === 500);
    expect(direct500).toMatchObject({
      level: 'error',
      requestId: ids.forced500,
      code: 'INTERNAL_ERROR',
    });
    expect(JSON.stringify(direct500)).not.toContain('fake-signature-value');
    expect(directLines.find((line) => line.msg === 'Login successful')).toMatchObject({
      requestId: ids.loginSuccess,
      userId: fixture.admin.id,
      role: 'admin',
      schoolId: null,
    });
    expect(directLines.find((line) => line.msg === 'Password change successful')).toMatchObject({
      requestId: ids.loginSuccess,
      userId: fixture.admin.id,
    });
    expect(directLines.find((line) => line.msg === 'Submission created')).toMatchObject({
      assignmentId: '30000000-0000-4000-8000-000000000001',
      deliveryId: '40000000-0000-4000-8000-000000000001',
      submissionId: '50000000-0000-4000-8000-000000000001',
      fileCount: 2,
    });
    expect(directLines.find((line) => line.msg === 'Submission resubmitted')).toMatchObject({
      assignmentId: '30000000-0000-4000-8000-000000000003',
      deliveryId: '40000000-0000-4000-8000-000000000003',
      submissionId: '50000000-0000-4000-8000-000000000003',
      fileCount: 1,
    });
    expect(directLines.find((line) => line.msg === 'Submission graded')).toMatchObject({
      submissionId: '50000000-0000-4000-8000-000000000002',
      assignmentId: '30000000-0000-4000-8000-000000000002',
      deliveryId: '40000000-0000-4000-8000-000000000002',
      actorId: fixture.schoolA.teacher.id,
    });
    const directSerialized = JSON.stringify(directLines);
    expect(directSerialized).not.toMatch(
      /answerText|overallFeedback|filename|gradePercent|rubricLevels|feedback/i,
    );
  });

  // Level policy: error means a human should look. Routine client mistakes must never produce an
  // error line (that includes Prisma's own error event on FK/unique/missing-row failures), and one
  // 500 must produce exactly one error line.
  it('logs no error line for client mistakes and exactly one for a 500', async () => {
    const tag = '30000000-0000-4000-8000-0000000000';
    const ids = {
      wrongPassword: `${tag}01`,
      validation: `${tag}02`,
      blockedDelete: `${tag}03`,
      missingDelete: `${tag}04`,
      expiredSubscription: `${tag}05`,
      forced500: `${tag}06`,
    };
    const usedCourse = await prisma.course.create({ data: { title: `Logging ${randomUUID()}` } });
    await prisma.module.create({
      data: { courseId: usedCourse.id, title: 'Module', position: 1 },
    });
    const unsubscribedCourse = await prisma.course.create({
      data: { title: `Unsubscribed ${randomUUID()}`, status: ContentStatus.ACTIVE },
    });
    const firstLine = streamChunks.length;
    const server = app.getHttpServer();

    await request(server)
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .set('X-Request-Id', ids.wrongPassword)
      .send({ steamxId: fixture.admin.steamxId, password: 'wrong-password' })
      .expect(401);
    await request(server)
      .post('/api/v1/test-logging/validation')
      .set('Origin', origin)
      .set('X-Request-Id', ids.validation)
      .send({ password: 1, email: 'bad' })
      .expect(400);
    await request(server)
      .delete(`/api/v1/courses/${usedCourse.id}`)
      .set('Origin', origin)
      .set('Cookie', adminCookie)
      .set('X-Request-Id', ids.blockedDelete)
      .expect(409);
    await request(server)
      .delete(`/api/v1/courses/${randomUUID()}`)
      .set('Origin', origin)
      .set('Cookie', adminCookie)
      .set('X-Request-Id', ids.missingDelete)
      .expect(404);
    const expired = await request(server)
      .post('/api/v1/deliveries')
      .set('Origin', origin)
      .set('Cookie', adminCookie)
      .set('X-Request-Id', ids.expiredSubscription)
      .send({
        schoolId: fixture.schoolA.school.id,
        courseId: unsubscribedCourse.id,
        academicYear: '2030-31',
        label: `Group ${randomUUID().slice(0, 8)}`,
      })
      .expect(403);
    expect(expired.body.code).toBe('SUBSCRIPTION_EXPIRED');
    await request(server)
      .get('/api/v1/test-logging/forced-500')
      .set('X-Request-Id', ids.forced500)
      .expect(500);
    await new Promise((resolve) => setTimeout(resolve, 25));

    const lines = streamChunks
      .slice(firstLine)
      .join('')
      .split(/\r?\n/)
      .filter((line) => line.trim().length > 0)
      .map((line) => JSON.parse(line) as Record<string, unknown>);
    const alarmLines = lines.filter((line) => line.level === 'error' || line.level === 'fatal');

    expect(alarmLines).toEqual([
      expect.objectContaining({ requestId: ids.forced500, msg: 'Unhandled request error' }),
    ]);
    expect(
      lines.filter((line) => line.requestId === ids.forced500 && line.statusCode === 500),
    ).toEqual(expect.arrayContaining([expect.objectContaining({ level: 'warn' })]));

    await prisma.module.deleteMany({ where: { courseId: usedCourse.id } });
    await prisma.course.deleteMany({
      where: { id: { in: [usedCourse.id, unsubscribedCourse.id] } },
    });
  });

  // Duplicate JSON keys make log queries depend on which copy the reader keeps; JSON.parse keeps the
  // last one, so the raw line is checked.
  it('writes each completion field once on the access line', async () => {
    const ids = {
      forbidden: '40000000-0000-4000-8000-000000000001',
      unmatched: '40000000-0000-4000-8000-000000000002',
    };
    const firstLine = streamChunks.length;

    await request(app.getHttpServer())
      .get('/api/v1/test-logging/forbidden')
      .set('Origin', origin)
      .set('Cookie', studentCookie)
      .set('X-Request-Id', ids.forbidden)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/no-such-route')
      .set('X-Request-Id', ids.unmatched)
      .expect(404);
    await new Promise((resolve) => setTimeout(resolve, 25));

    const accessLine = (requestId: string) => {
      const rawLines = streamChunks
        .slice(firstLine)
        .join('')
        .split(/\r?\n/)
        .filter((line) => line.includes(requestId) && line.includes('"responseTime"'));
      expect(rawLines).toHaveLength(1);
      const rawLine = rawLines[0] ?? '';
      const countKey = (key: string) => rawLine.split(`"${key}":`).length - 1;
      // Top-level key plus the copy inside the serialized `res` / `req` object.
      for (const key of ['statusCode', 'method']) {
        expect(countKey(key), key).toBe(2);
      }
      for (const key of ['responseTime', 'requestId', 'route', 'ip']) {
        expect(countKey(key), key).toBe(1);
      }
      return { parsed: JSON.parse(rawLine) as Record<string, unknown>, countKey };
    };

    const forbidden = accessLine(ids.forbidden);
    expect(forbidden.countKey('userId')).toBe(1);
    expect(forbidden.parsed).toMatchObject({
      level: 'warn',
      requestId: ids.forbidden,
      statusCode: 403,
      errorCode: 'FORBIDDEN',
      userId: fixture.schoolA.student.id,
      role: 'student',
    });
    expect(accessLine(ids.unmatched).parsed).toMatchObject({
      requestId: ids.unmatched,
      statusCode: 404,
      route: '/api/v1/no-such-route',
    });
  });

  // Latency is grouped by endpoint, so ids must not split one route into many log groups.
  it('logs the matched route pattern on the access line', async () => {
    const ids = {
      matched: '40000000-0000-4000-8000-000000000003',
      unmatched: '40000000-0000-4000-8000-000000000004',
    };
    const deliveryId = randomUUID();
    const firstLine = streamChunks.length;

    await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${deliveryId}`)
      .set('Origin', origin)
      .set('Cookie', adminCookie)
      .set('X-Request-Id', ids.matched)
      .expect(404);
    await request(app.getHttpServer())
      .get('/api/v1/no-such-route')
      .set('X-Request-Id', ids.unmatched)
      .expect(404);
    await new Promise((resolve) => setTimeout(resolve, 25));

    const accessLines = streamChunks
      .slice(firstLine)
      .join('')
      .split(/\r?\n/)
      .filter((line) => line.includes('"responseTime"'))
      .map((line) => JSON.parse(line) as Record<string, unknown>);
    expect(accessLines.find((line) => line.requestId === ids.matched)).toMatchObject({
      route: `/api/v1/deliveries/${deliveryId}`,
      routePattern: '/api/v1/deliveries/:id',
    });
    // Unmatched paths fall into Nest's single catch-all route, never one group per raw path.
    const unmatched = accessLines.find((line) => line.requestId === ids.unmatched);
    expect(unmatched?.route).toBe('/api/v1/no-such-route');
    expect(String(unmatched?.routePattern)).not.toContain('no-such-route');
  });

  it('logs the dates and limit of an upcoming term that revoke deletes', async () => {
    // Revoke removes the row, so this line is the only record of what the school had.
    const course = await prisma.course.create({
      data: { title: 'Revoke log', status: ContentStatus.ACTIVE },
    });
    const term = { startDate: '2098-01-01', endDate: '2098-12-31', maxDeliveries: 4 };
    const subscription = await prisma.subscription.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        courseId: course.id,
        startDate: new Date(term.startDate),
        endDate: new Date(term.endDate),
        maxDeliveries: term.maxDeliveries,
      },
    });
    const firstLine = streamChunks.length;

    await request(app.getHttpServer())
      .post(`/api/v1/subscriptions/${subscription.id}/revoke`)
      .set('Origin', origin)
      .set('Cookie', adminCookie)
      .expect(204);

    const revoked = streamChunks
      .slice(firstLine)
      .join('')
      .split(/\r?\n/)
      .find((line) => line.includes('Subscription revoked'));
    expect(JSON.parse(revoked ?? '{}')).toMatchObject({
      subscriptionId: subscription.id,
      outcome: 'DELETE',
      before: term,
    });
    await prisma.course.delete({ where: { id: course.id } });
  });

  afterAll(async () => {
    if (previousLogLevel === undefined) {
      delete process.env.LOG_LEVEL;
    } else {
      process.env.LOG_LEVEL = previousLogLevel;
    }
    setPinoHttpStreamForTests(undefined);
    if (fixture && prisma) {
      await cleanupFixtures(
        prisma,
        [
          fixture.admin.id,
          fixture.schoolA.teacher.id,
          fixture.schoolA.student.id,
          fixture.schoolB.teacher.id,
          fixture.schoolB.student.id,
        ],
        [fixture.schoolA.school.id, fixture.schoolB.school.id],
        [fixture.schoolA.section.id, fixture.schoolB.section.id],
      );
    }
    if (app) await app.close();
  });
});
