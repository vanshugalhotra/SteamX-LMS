/** Normalizes framework, middleware, and persistence errors into the API response envelope. */
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { Logger } from 'nestjs-pino';
import { isPgPoolTimeoutError, mapPrismaError } from '../errors/prisma-error.js';
import { API_ERROR, HTTP_ERROR_CODES } from '../errors/api-errors.js';

// A dependency outage fails many requests at once; one error line per code per minute is enough.
const DEPENDENCY_OUTAGE_LOG_INTERVAL_MS = 60_000;

type ExceptionResponse = {
  code?: unknown;
  message?: unknown;
  details?: unknown;
};

/** Keeps framework and middleware exceptions inside the API's stable error envelope. */
function getStatusCode(exception: unknown): number {
  if (exception instanceof HttpException) {
    return exception.getStatus();
  }

  // Body-parser errors are Error instances with an exposed 4xx status or a known parser type.
  if (exception instanceof Error) {
    const middlewareError = exception as Error & {
      expose?: unknown;
      status?: unknown;
      statusCode?: unknown;
      type?: unknown;
    };
    const status =
      typeof middlewareError.status === 'number'
        ? middlewareError.status
        : typeof middlewareError.statusCode === 'number'
          ? middlewareError.statusCode
          : undefined;
    const knownParserType =
      middlewareError.type === 'entity.parse.failed' || middlewareError.type === 'entity.too.large';
    if (
      typeof status === 'number' &&
      status >= 400 &&
      status < 500 &&
      (middlewareError.expose === true || knownParserType)
    ) {
      return status;
    }
  }

  return 500;
}

function getExceptionResponse(exception: unknown): ExceptionResponse | undefined {
  if (!(exception instanceof HttpException)) {
    return undefined;
  }

  const exceptionResponse = exception.getResponse();
  if (typeof exceptionResponse !== 'object' || exceptionResponse === null) {
    return undefined;
  }

  return exceptionResponse as ExceptionResponse;
}

// Dependency outages keep their code on the wire so clients can retry; other 5xx become INTERNAL_ERROR.
const DEPENDENCY_OUTAGES: ReadonlyMap<unknown, { dependency: string; msg: string }> = new Map([
  [
    API_ERROR.DATABASE_UNAVAILABLE.code,
    // Pool exhausted, transaction timed out or server unreachable; the logged err tells which.
    { dependency: 'postgres', msg: 'Database unavailable' },
  ],
  [
    API_ERROR.DATABASE_QUERY_TIMEOUT.code,
    { dependency: 'postgres', msg: 'Database query timed out' },
  ],
  [
    API_ERROR.STORAGE_UNAVAILABLE.code,
    { dependency: 's3', msg: 'Storage temporarily unavailable' },
  ],
]);

function isPublicServerErrorCode(code: unknown): boolean {
  return DEPENDENCY_OUTAGES.has(code);
}

function getMessage(
  exception: unknown,
  exceptionResponse: ExceptionResponse | undefined,
  statusCode: number,
): string {
  if (statusCode === 429) {
    return 'Too many requests. Please try again later.';
  }
  if (
    exception instanceof HttpException &&
    statusCode === 400 &&
    exceptionResponse?.message === 'Validation failed (uuid is expected)'
  ) {
    return 'Invalid identifier in request';
  }
  if (statusCode >= 500 && !isPublicServerErrorCode(exceptionResponse?.code)) {
    return API_ERROR.INTERNAL_ERROR.message;
  }
  if (typeof exceptionResponse?.message === 'string') {
    return exceptionResponse.message;
  }
  if (Array.isArray(exceptionResponse?.message)) {
    return exceptionResponse.message.join(', ');
  }
  if (exception instanceof HttpException) {
    return exception.message;
  }

  return 'Request failed';
}

function getCode(exceptionResponse: ExceptionResponse | undefined, statusCode: number): string {
  if (statusCode >= 500 && !isPublicServerErrorCode(exceptionResponse?.code)) {
    return API_ERROR.INTERNAL_ERROR.code;
  }
  if (typeof exceptionResponse?.code === 'string') {
    return exceptionResponse.code;
  }

  return HTTP_ERROR_CODES[statusCode] ?? API_ERROR.HTTP_ERROR.code;
}

/** Maps the exception to the public status, code, safe message, and request ID. */
@Injectable()
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly outageLogState = new Map<string, { lastLoggedAt: number; suppressed: number }>();

  constructor(private readonly logger: Logger) {}

  /**
   * Logs each server error once at error level (dependency outages sampled per code) while withholding
   * details from clients. Client errors are not logged here; the access log records them at warn.
   */
  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    if (response.headersSent) {
      return;
    }

    const requestId = request.id ?? randomUUID();
    const isPoolTimeout = isPgPoolTimeoutError(exception);
    const error = isPoolTimeout
      ? new ServiceUnavailableException(API_ERROR.DATABASE_UNAVAILABLE)
      : (mapPrismaError(exception) ?? exception);
    const statusCode = getStatusCode(error);
    const exceptionResponse = getExceptionResponse(error);
    const isMalformedUuid =
      error instanceof HttpException &&
      statusCode === 400 &&
      exceptionResponse?.message === 'Validation failed (uuid is expected)';
    const isServerError = statusCode >= 500;
    const code = getCode(exceptionResponse, statusCode);
    response.locals ??= {};
    response.locals.errorCode = code;
    response.locals.statusCode = statusCode;

    if (isServerError) {
      // Tells the access log this 5xx is already reported, so it does not log it again at error.
      response.locals.serverErrorLogged = true;
      const originalError =
        exception instanceof Error ? exception : new Error('A non-Error value was thrown');
      this.logServerError(originalError, {
        requestId,
        code,
        statusCode,
        method: request.method,
        route: request.route?.path,
      });
    }

    if (statusCode === 429 && response.getHeader('Retry-After') === undefined) {
      const retryAfter = ['Retry-After-user', 'Retry-After-ip', 'Retry-After-login']
        .map((header) => response.getHeader(header))
        .find((value) => value !== undefined);
      const retryAfterSeconds = Number(retryAfter);
      response.setHeader(
        'Retry-After',
        Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
          ? Math.ceil(retryAfterSeconds).toString()
          : '60',
      );
    }

    response.status(statusCode).json({
      statusCode,
      code,
      message: getMessage(error, exceptionResponse, statusCode),
      ...(statusCode < 500 &&
        !isMalformedUuid &&
        exceptionResponse?.details !== undefined && { details: exceptionResponse.details }),
      requestId,
    });
  }

  private logServerError(
    err: Error,
    fields: {
      requestId: unknown;
      code: string;
      statusCode: number;
      method?: string;
      route?: unknown;
    },
  ): void {
    // nestjs-pino's Logger reads a trailing string argument as the context, so msg goes in the object.
    const outage = DEPENDENCY_OUTAGES.get(fields.code);
    if (!outage) {
      this.logger.error({ err, ...fields, msg: 'Unhandled request error' });
      return;
    }

    const now = Date.now();
    const state = this.outageLogState.get(fields.code);
    if (state && now - state.lastLoggedAt < DEPENDENCY_OUTAGE_LOG_INTERVAL_MS) {
      state.suppressed += 1;
      return;
    }
    this.logger.error({
      err,
      ...fields,
      dependency: outage.dependency,
      suppressedCount: state?.suppressed ?? 0,
      msg: outage.msg,
    });
    this.outageLogState.set(fields.code, { lastLoggedAt: now, suppressed: 0 });
  }
}
