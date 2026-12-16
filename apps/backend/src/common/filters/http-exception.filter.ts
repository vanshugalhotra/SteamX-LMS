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

const POOL_TIMEOUT_WARNING_INTERVAL_MS = 60_000;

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
const PUBLIC_SERVER_ERROR_CODES: ReadonlySet<unknown> = new Set([
  API_ERROR.DATABASE_UNAVAILABLE.code,
  API_ERROR.DATABASE_QUERY_TIMEOUT.code,
  API_ERROR.STORAGE_UNAVAILABLE.code,
]);

function isPublicServerErrorCode(code: unknown): boolean {
  return PUBLIC_SERVER_ERROR_CODES.has(code);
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
  private lastPoolTimeoutWarningAt: number | undefined;
  private suppressedPoolTimeoutWarnings = 0;

  constructor(private readonly logger: Logger) {}

  /** Logs unexpected server errors internally while withholding details from clients. */
  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    if (response.headersSent) {
      return;
    }

    const requestId = request.id ?? randomUUID();
    const isPoolTimeout = isPgPoolTimeoutError(exception);
    if (isPoolTimeout) {
      this.logPoolTimeoutWarning(exception, requestId);
    }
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

    if (isServerError && !isPoolTimeout) {
      const originalError =
        exception instanceof Error ? exception : new Error('A non-Error value was thrown');
      this.logger.error({
        err: originalError,
        requestId,
        code,
        statusCode,
        msg: 'Unhandled request error',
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

  private logPoolTimeoutWarning(error: Error, requestId: unknown): void {
    const now = Date.now();
    if (
      this.lastPoolTimeoutWarningAt !== undefined &&
      now - this.lastPoolTimeoutWarningAt < POOL_TIMEOUT_WARNING_INTERVAL_MS
    ) {
      this.suppressedPoolTimeoutWarnings += 1;
      return;
    }

    this.logger.warn(
      { err: error, requestId, suppressedCount: this.suppressedPoolTimeoutWarnings },
      'Database connection pool exhausted',
    );
    this.lastPoolTimeoutWarningAt = now;
    this.suppressedPoolTimeoutWarnings = 0;
  }
}
