import {
  BadRequestException,
  INestApplication,
  RequestMethod,
  ValidationPipe,
  VersioningType,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { ValidationError } from 'class-validator';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import type { Server } from 'node:http';
import { AUTH_COOKIE_NAME } from './auth/auth.constants.js';
import type { Env } from './config/env.schema.js';
import { API_ERROR } from './common/errors/api-errors.js';
import { rejectWideObjects } from './common/validation/object-key-limit.js';
import { getValidationDetails } from './common/validation/validation-details.js';

export const JSON_BODY_LIMIT = '1mb';
const TRUST_PROXY_HOPS = 2; // CloudFront -> ALB -> app.
const KEEP_ALIVE_TIMEOUT_MS = 65_000;
const HEADERS_TIMEOUT_MS = 66_000;
const REQUEST_TIMEOUT_MS = 70_000;

/** Configures the Nest application before it begins accepting requests. */
export function configureApp(app: INestApplication): void {
  const server = app.getHttpServer() as Server;
  server.keepAliveTimeout = KEEP_ALIVE_TIMEOUT_MS;
  server.headersTimeout = HEADERS_TIMEOUT_MS;
  server.requestTimeout = REQUEST_TIMEOUT_MS;
  app.getHttpAdapter().getInstance().set('trust proxy', TRUST_PROXY_HOPS);

  app.useLogger(app.get(Logger));
  app.flushLogs();

  const config = app.get<ConfigService<Env, true>>(ConfigService);

  const httpAdapter = app.getHttpAdapter();
  if (!httpAdapter.useBodyParser) {
    throw new Error('The configured HTTP adapter must support body parsing.');
  }
  httpAdapter.useBodyParser('json', false, { limit: JSON_BODY_LIMIT });
  app.use(rejectWideObjects);
  app.use(cookieParser());
  app.use(helmet());
  if (config.get('SWAGGER_ENABLED', { infer: true })) {
    app.use(
      '/api/docs',
      helmet({
        contentSecurityPolicy: {
          directives: {
            ...helmet.contentSecurityPolicy.getDefaultDirectives(),
            'script-src': ["'self'", "'unsafe-inline'"],
            'style-src': ["'self'", "'unsafe-inline'"],
            'img-src': ["'self'", 'data:'],
          },
        },
      }),
    );
  }

  app.enableCors({
    origin: config.get('CORS_ORIGINS', { infer: true }),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id', 'Retry-After'],
  });
  app.setGlobalPrefix('api', {
    exclude: [{ path: 'health/*path', method: RequestMethod.GET }],
  });
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errors: ValidationError[]) =>
        new BadRequestException({
          ...API_ERROR.VALIDATION_ERROR,
          details: getValidationDetails(errors),
        }),
    }),
  );

  if (config.get('SWAGGER_ENABLED', { infer: true })) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('STEAMX LMS API')
      .setDescription(
        'API documentation for STEAMX LMS. State-changing requests require an Origin header matching an entry in CORS_ORIGINS. Browsers send Origin automatically; tools such as Postman must set it explicitly.',
      )
      .setVersion('1')
      .addCookieAuth(AUTH_COOKIE_NAME, { type: 'apiKey', in: 'cookie' }, 'cookieAuth')
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('docs', app, document, { useGlobalPrefix: true });
  }

  app.enableShutdownHooks();
}
