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
import { Writable } from 'node:stream';
import { App } from 'supertest/types.js';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/configure-app.js';
import { Public } from '../../src/auth/decorators/public.decorator.js';
import { AuthenticatedOnly } from '../../src/auth/decorators/authenticated-only.decorator.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { createTwoSchoolFixture, TENANCY_TEST_PASSWORD } from '../support/factories/fixtures.js';
import { loginAsCookie } from '../support/login.js';
import { cleanupFixtures } from '../support/setup/cleanup.js';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../src/config/env.schema.js';
import { PINO_HTTP_STREAM, setPinoHttpStreamForTests } from '../../src/logging/logging.module.js';
import { buildPinoHttpOptions } from '../../src/logging/logging.module.js';
import pino from 'pino';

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
  let previousLogLevel: string | undefined;

  beforeAll(async () => {
    previousLogLevel = process.env.LOG_LEVEL;
    process.env.LOG_LEVEL = 'trace';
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
