import {
  Body,
  Controller,
  Get,
  HttpException,
  INestApplication,
  Module,
  Post,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { IsString, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { Public } from '../../src/auth/decorators/public.decorator.js';
import { configureApp } from '../../src/configure-app.js';
import type { Env } from '../../src/config/env.schema.js';

class LessonBlockRequest {
  @IsString()
  name!: string;
}

class ValidationRequest {
  @ValidateNested()
  @Type(() => LessonBlockRequest)
  block!: LessonBlockRequest;
}

@Controller('test-validation')
@Public()
class ValidationTestController {
  @Post()
  create(@Body() body: ValidationRequest): ValidationRequest {
    return body;
  }

  @Get('unprocessable')
  unprocessable(): never {
    throw new HttpException('Unprocessable Entity', 422);
  }

  @Get('throw-error')
  throwError(): never {
    throw new Error('private thrown error message');
  }

  @Get('throw-string')
  throwString(): never {
    throw 'private thrown string';
  }

  @Get('throw-object')
  throwObject(): never {
    throw {
      status: 400,
      message: 'private object message',
      details: ['private object details'],
    };
  }
}

@Module({
  imports: [AppModule],
  controllers: [ValidationTestController],
})
class BootstrapTestModule {}

describe('API bootstrap (e2e)', () => {
  let app: INestApplication<App>;
  let origin: string;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [BootstrapTestModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    const configuredOrigin = app
      .get<ConfigService<Env, true>>(ConfigService)
      .get('CORS_ORIGINS', { infer: true })[0];
    if (!configuredOrigin) {
      throw new Error('Bootstrap E2E tests require at least one CORS_ORIGINS entry.');
    }
    origin = configuredOrigin;
    await app.init();
  });

  it('returns unified errors and rejects an unconfigured CORS origin', async () => {
    const missingRoute = await request(app.getHttpServer()).get('/api/v1/not-found').expect(404);

    expect(missingRoute.body).toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
      requestId: missingRoute.headers['x-request-id'],
    });
    expect(missingRoute.body.message).toEqual(expect.any(String));

    const validationFailure = await request(app.getHttpServer())
      .post('/api/v1/test-validation')
      .set('Origin', origin)
      .send({ block: { name: 42, extra: 'not allowed' } })
      .expect(400);

    expect(validationFailure.body).toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      requestId: validationFailure.headers['x-request-id'],
    });
    expect(validationFailure.body.details).toEqual(
      expect.arrayContaining([
        { field: 'block.name', errors: ['Name must be text.'] },
        { field: 'block.extra', errors: ['Extra is not an allowed field.'] },
      ]),
    );

    const disallowedOrigin = await request(app.getHttpServer())
      .get('/health/live')
      .set('Origin', 'https://not-configured.example')
      .expect(200);

    expect(disallowedOrigin.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('returns a 400 envelope for malformed JSON', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/test-validation')
      .set('Origin', origin)
      .set('Content-Type', 'application/json')
      .send('{"broken":')
      .expect(400);

    expect(response.body).toMatchObject({
      statusCode: 400,
      code: 'BAD_REQUEST',
      requestId: expect.any(String),
    });
  });

  it('returns a 413 envelope for a real request body over 1 MB', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/test-validation')
      .set('Origin', origin)
      .set('Content-Type', 'application/json')
      .send(Buffer.alloc(1024 * 1024 + 1, 0x20))
      .expect(413);

    expect(response.body).toMatchObject({
      statusCode: 413,
      code: 'PAYLOAD_TOO_LARGE',
      requestId: expect.any(String),
    });
  });

  it.each([
    ['top-level', (wide: object) => ({ steamxId: 'NOBODY-1', password: 'x', ...wide })],
    ['nested', (wide: object) => ({ steamxId: 'NOBODY-1', password: { inner: [wide] } })],
  ])('rejects a login body with a huge %s object before validating it', async (_label, build) => {
    // Just under 1 MB. Without the key limit this blocks the event loop for seconds.
    const wide = Object.fromEntries(Array.from({ length: 90_000 }, (_, i) => [`k${i}`, 0]));
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send(build(wide))
      .expect(400);

    // One error for the whole body, not one per field.
    expect(response.body).toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      details: [{ field: 'body', errors: ['An object in the request has too many fields.'] }],
      requestId: expect.any(String),
    });
  });

  it('preserves an uncoded 422 status with its fallback code', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/test-validation/unprocessable')
      .set('Origin', origin)
      .expect(422);

    expect(response.body).toMatchObject({
      statusCode: 422,
      code: 'UNPROCESSABLE_ENTITY',
      requestId: response.headers['x-request-id'],
    });
  });

  it.each([
    ['Error', 'throw-error', 'private thrown error message'],
    ['string', 'throw-string', 'private thrown string'],
    ['object with status', 'throw-object', 'private object message'],
  ])('normalizes a thrown %s to a safe 500 envelope', async (_label, path, privateMessage) => {
    const response = await request(app.getHttpServer())
      .get(`/api/v1/test-validation/${path}`)
      .set('Origin', origin)
      .expect(500);

    expect(response.body).toMatchObject({
      statusCode: 500,
      code: 'INTERNAL_ERROR',
      requestId: response.headers['x-request-id'],
    });
    expect(response.body).not.toHaveProperty('details');
    expect(JSON.stringify(response.body)).not.toContain(privateMessage);
  });

  afterEach(async () => {
    await app.close();
  });
});
