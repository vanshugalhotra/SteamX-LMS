/** Configures request-scoped structured logs, request IDs, and sensitive-field redaction. */
import { Injectable, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { IncomingMessage, ServerResponse } from 'node:http';
import type { DestinationStream } from 'pino';
import pino from 'pino';
import { LoggerModule as PinoLoggerModule, PinoLogger } from 'nestjs-pino';
import type { Request, Response, NextFunction } from 'express';
import { REDACTED_LOG_PATHS } from './logging.constants.js';
import type { Env } from '../config/env.schema.js';
import { serializeError } from './serialize-error.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const PINO_HTTP_STREAM = Symbol('PINO_HTTP_STREAM');
let testPinoHttpStream: DestinationStream | undefined;

export function setPinoHttpStreamForTests(stream: DestinationStream | undefined): void {
  testPinoHttpStream = stream;
}

/**
 * Outcome fields known only when the response finishes. requestId and the caller (userId, role,
 * schoolId) are already bound by `assign` in RequestContextMiddleware and AuthGuard.
 * routePattern (e.g. /api/v1/deliveries/:id) groups latency by endpoint; unmatched paths share
 * Nest's catch-all pattern.
 */
function completionFields(req: Request, res: Response): Record<string, unknown> {
  const routePattern: unknown = req.route?.path;
  return {
    statusCode: res.statusCode,
    ...(typeof routePattern === 'string' ? { routePattern } : {}),
    ...(typeof res.locals.errorCode === 'string' ? { errorCode: res.locals.errorCode } : {}),
  };
}

export function buildPinoHttpOptions(config: ConfigService<Env, true>): Record<string, unknown> {
  const nodeEnv = config.get('NODE_ENV', { infer: true });
  const logLevel = config.get('LOG_LEVEL', { infer: true });
  const version = config.get('GIT_SHA', { infer: true });

  return {
    level: logLevel,
    quietReqLogger: true,
    base: {
      service: 'steamx-api',
      env: nodeEnv,
      version,
    },
    timestamp: pino.stdTimeFunctions.isoTime,
    ...(nodeEnv !== 'development'
      ? {
          formatters: {
            level: (label: string) => ({ level: label }),
          },
        }
      : {}),
    serializers: {
      err: serializeError,
      req: (req: IncomingMessage & { ip?: string }) => ({
        id: req.id,
        method: req.method,
        url: req.url?.split('?')[0],
        ip: req.ip,
      }),
      res: (res: ServerResponse) => ({
        statusCode: res.statusCode,
      }),
    },
    redact: {
      paths: REDACTED_LOG_PATHS,
      censor: '[Redacted]',
    },
    genReqId: (req: IncomingMessage, res: ServerResponse) => {
      const incomingId = req.headers['x-request-id'];
      const requestId =
        typeof incomingId === 'string' && UUID_PATTERN.test(incomingId) ? incomingId : randomUUID();

      res.setHeader('X-Request-Id', requestId);
      return requestId;
    },
    // pino-http binds customProps at request start and again at finish, writing a second copy of any
    // key whose value changed. Only values fixed at the start go here; outcome fields are added once
    // on the completion line below. pino-http writes responseTime itself.
    customProps: (req: Request) => ({
      method: req.method,
      // originalUrl: Express strips mount prefixes from req.url while routing.
      route: req.originalUrl.split('?')[0],
      ip: req.ip,
    }),
    customSuccessObject: (req: Request, res: Response, value: object) => ({
      ...value,
      ...completionFields(req, res),
    }),
    customErrorObject: (req: Request, res: Response, _error: Error, value: object) => ({
      ...value,
      ...completionFields(req, res),
    }),
    // One error signal per 500: when the exception filter already logged it (with the stack), the
    // access line is a warn record of the request, not a second error.
    customLogLevel: (_req: IncomingMessage, res: ServerResponse, error?: Error) => {
      const reported = (res as Partial<Response>).locals?.serverErrorLogged === true;
      if (error || res.statusCode >= 500) return reported ? 'warn' : 'error';
      if (res.statusCode >= 400) return 'warn';
      return 'info';
    },
    autoLogging: {
      ignore: (req: IncomingMessage) => {
        const path = req.url?.split('?')[0];
        return path === '/health' || path?.startsWith('/health/') === true;
      },
    },
    ...(nodeEnv === 'development'
      ? {
          transport: {
            target: 'pino-pretty',
            options: { colorize: true },
          },
        }
      : {}),
  };
}

@Injectable()
class RequestContextMiddleware {
  constructor(private readonly logger: PinoLogger) {}

  use(req: Request, _res: Response, next: NextFunction): void {
    this.logger.assign({ requestId: req.id });
    next();
  }
}

@Module({
  providers: [
    {
      provide: PINO_HTTP_STREAM,
      useFactory: () => testPinoHttpStream,
    },
  ],
  exports: [PINO_HTTP_STREAM],
})
class PinoHttpStreamModule {}

@Module({
  providers: [RequestContextMiddleware],
  imports: [
    PinoHttpStreamModule,
    PinoLoggerModule.forRootAsync({
      imports: [ConfigModule, PinoHttpStreamModule],
      inject: [ConfigService, PINO_HTTP_STREAM],
      useFactory: (config: ConfigService<Env, true>, stream: DestinationStream | undefined) => {
        const pinoHttp = buildPinoHttpOptions(config);
        return {
          assignResponse: true,
          pinoHttp: stream === undefined ? pinoHttp : [pinoHttp, stream],
        };
      },
    }),
  ],
})
export class LoggingModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestContextMiddleware).forRoutes('{*path}');
  }
}
