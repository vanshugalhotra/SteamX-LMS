import {
  ArgumentsHost,
  BadRequestException,
  HttpException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Logger } from 'nestjs-pino';
import { Prisma } from '../../generated/prisma/client.js';
import { HttpExceptionFilter } from './http-exception.filter.js';

describe('HttpExceptionFilter', () => {
  it('maps Prisma unique constraint errors to a generic conflict response', () => {
    const logger = { error: vi.fn() } as unknown as Logger;
    const filter = new HttpExceptionFilter(logger);
    const setStatus = vi.fn().mockReturnThis();
    const sendJson = vi.fn();
    const response = {
      headersSent: false,
      status: setStatus,
      json: sendJson,
    };
    const host = {
      switchToHttp: () => ({
        getRequest: () => ({ id: 'request-id' }),
        getResponse: () => response,
      }),
    } as unknown as ArgumentsHost;
    const error = new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
      code: 'P2002',
      clientVersion: '7.10.0',
      meta: {
        target: ['private_column'],
        constraint: 'private_constraint',
      },
    });

    filter.catch(error, host);

    expect(setStatus).toHaveBeenCalledWith(409);
    expect(sendJson).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 409,
        code: 'CONFLICT',
        requestId: 'request-id',
      }),
    );
    expect(JSON.stringify(sendJson.mock.calls)).not.toContain('private_');
  });

  // Foreign-key and missing-record Prisma errors map to stable API conflict/not-found codes.
  it.each([
    ['P2003', 409, 'RELATED_DATA_CONFLICT'],
    ['P2025', 404, 'NOT_FOUND'],
  ])('maps Prisma error %s to its safe status and code', (code, statusCode, publicCode) => {
    const { filter, json, status } = createFilter();
    const error = Object.assign(new Error('private relation detail'), {
      name: 'PrismaClientKnownRequestError',
      code,
    });

    filter.catch(error, createHost(json, status));

    expect(status).toHaveBeenCalledWith(statusCode);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode,
        code: publicCode,
        requestId: 'request-id',
      }),
    );
    expect(JSON.stringify(json.mock.calls)).not.toContain('private relation detail');
  });

  // Domain errors preserve their public code while keeping the standard response envelope.
  it('preserves a domain error code in the uniform envelope', () => {
    const { filter, json, status } = createFilter();

    filter.catch(
      new BadRequestException({ code: 'FIELD_NOT_APPLICABLE', message: 'Invalid field' }),
      createHost(json, status),
    );

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        code: 'FIELD_NOT_APPLICABLE',
        requestId: 'request-id',
      }),
    );
  });

  it('keeps the storage-unavailable code on the wire so clients can retry', () => {
    const { filter, json, status } = createFilter();

    filter.catch(
      new ServiceUnavailableException(
        { code: 'STORAGE_UNAVAILABLE', message: 'File storage temporarily unavailable' },
        { cause: new Error('private S3 detail') },
      ),
      createHost(json, status),
    );

    expect(status).toHaveBeenCalledWith(503);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 503,
        code: 'STORAGE_UNAVAILABLE',
        message: 'File storage temporarily unavailable',
      }),
    );
    expect(JSON.stringify(json.mock.calls)).not.toContain('private S3 detail');
  });

  // Pool exhaustion is a dependency failure that users see, so it is logged at error, naming postgres.
  it('maps pool acquisition timeouts to a stable 503 and logs one error naming the dependency', () => {
    const { filter, json, status, logError, warn } = createFilter();
    const host = createHost(json, status);

    filter.catch(new Error('timeout exceeded when trying to connect'), host);

    expect(status).toHaveBeenCalledWith(503);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 503,
        code: 'DATABASE_UNAVAILABLE',
        requestId: 'request-id',
      }),
    );
    expect(warn).not.toHaveBeenCalled();
    expect(logError).toHaveBeenCalledOnce();
    expect(logError).toHaveBeenCalledWith(
      expect.objectContaining({
        requestId: 'request-id',
        dependency: 'postgres',
        suppressedCount: 0,
        msg: 'Database unavailable',
      }),
    );
    expect(responseOf(host).locals.serverErrorLogged).toBe(true);
  });

  // Seen in a restore drill: an unreachable database returned 500 INTERNAL_ERROR and logged every request.
  it('maps an unreachable database to a retryable 503 and logs it once as a postgres outage', () => {
    const { filter, json, status, logError } = createFilter();
    const now = vi.spyOn(Date, 'now').mockReturnValue(10_000);
    const unreachable = new Prisma.PrismaClientKnownRequestError(
      "Can't reach database server at private-host:5432",
      { code: 'P1001', clientVersion: '7.10.0' },
    );

    try {
      filter.catch(unreachable, createHost(json, status));
      filter.catch(unreachable, createHost(json, status));
    } finally {
      now.mockRestore();
    }

    expect(status).toHaveBeenCalledWith(503);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 503, code: 'DATABASE_UNAVAILABLE' }),
    );
    expect(JSON.stringify(json.mock.calls)).not.toContain('private-host');
    expect(logError).toHaveBeenCalledOnce();
    expect(logError).toHaveBeenCalledWith(
      expect.objectContaining({ dependency: 'postgres', msg: 'Database unavailable' }),
    );
  });

  it('samples repeated dependency-outage errors per code and reports suppressed failures', () => {
    const { filter, json, status, logError } = createFilter();
    const now = vi.spyOn(Date, 'now').mockReturnValue(10_000);
    const poolTimeout = new Error('timeout exceeded when trying to connect');
    const storageDown = new ServiceUnavailableException(
      { code: 'STORAGE_UNAVAILABLE', message: 'File storage temporarily unavailable' },
      { cause: new Error('SlowDown') },
    );

    try {
      filter.catch(poolTimeout, createHost(json, status));
      filter.catch(poolTimeout, createHost(json, status));
      filter.catch(storageDown, createHost(json, status));
      expect(logError).toHaveBeenCalledTimes(2);
      expect(logError).toHaveBeenLastCalledWith(
        expect.objectContaining({ dependency: 's3', msg: 'Storage temporarily unavailable' }),
      );

      now.mockReturnValue(70_000);
      filter.catch(poolTimeout, createHost(json, status));

      expect(logError).toHaveBeenCalledTimes(3);
      expect(logError).toHaveBeenLastCalledWith(
        expect.objectContaining({
          requestId: 'request-id',
          suppressedCount: 1,
          msg: 'Database unavailable',
        }),
      );
    } finally {
      now.mockRestore();
    }
  });

  it('logs every unexpected 500 once, with its message in msg', () => {
    const { filter, json, status, logError } = createFilter();

    filter.catch(new Error('bug'), createHost(json, status));
    filter.catch(new Error('bug'), createHost(json, status));

    expect(logError).toHaveBeenCalledTimes(2);
    expect(logError).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'INTERNAL_ERROR', msg: 'Unhandled request error' }),
    );
  });

  it('does not log client errors', () => {
    const { filter, json, status, logError, warn } = createFilter();

    filter.catch(new NotFoundException(), createHost(json, status));

    expect(logError).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it('preserves the statement-timeout error code in the response envelope', () => {
    const { filter, json, status } = createFilter();
    const error = new Prisma.PrismaClientKnownRequestError(
      'canceling statement due to statement timeout',
      {
        code: 'P2010',
        clientVersion: '7.10.0',
        meta: { driverAdapterError: { cause: { originalCode: '57014' } } },
      },
    );

    filter.catch(error, createHost(json, status));

    expect(status).toHaveBeenCalledWith(503);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 503,
        code: 'DATABASE_QUERY_TIMEOUT',
        requestId: 'request-id',
      }),
    );
  });

  it('copies a named throttler Retry-After value to the standard header', () => {
    const { filter, json, status } = createFilter();
    const headers = new Map<string, string>([['Retry-After-login', '17']]);
    const response = {
      headersSent: false,
      getHeader: (name: string) => headers.get(name),
      setHeader: (name: string, value: string) => headers.set(name, value),
      status,
      json,
    };
    const host = {
      switchToHttp: () => ({
        getRequest: () => ({ id: 'request-id' }),
        getResponse: () => response,
      }),
    } as unknown as ArgumentsHost;

    filter.catch(
      new HttpException({ code: 'TOO_MANY_REQUESTS', message: 'Too many requests' }, 429),
      host,
    );

    expect(headers.get('Retry-After')).toBe('17');
    expect(status).toHaveBeenCalledWith(429);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 429,
        code: 'TOO_MANY_REQUESTS',
        requestId: 'request-id',
      }),
    );
  });

  it('preserves an existing standard Retry-After header', () => {
    const { filter, json, status } = createFilter();
    const headers = new Map<string, string>([['Retry-After', '9']]);
    const response = {
      headersSent: false,
      getHeader: (name: string) => headers.get(name),
      setHeader: (name: string, value: string) => headers.set(name, value),
      status,
      json,
    };
    const host = {
      switchToHttp: () => ({
        getRequest: () => ({ id: 'request-id' }),
        getResponse: () => response,
      }),
    } as unknown as ArgumentsHost;

    filter.catch(
      new HttpException({ code: 'TOO_MANY_REQUESTS', message: 'Too many requests' }, 429),
      host,
    );

    expect(headers.get('Retry-After')).toBe('9');
  });
});

function createFilter() {
  const logError = vi.fn();
  const warn = vi.fn();
  const filter = new HttpExceptionFilter({ error: logError, warn } as unknown as Logger);
  const status = vi.fn().mockReturnThis();
  const json = vi.fn();

  return { filter, status, json, warn, logError };
}

function responseOf(host: ArgumentsHost) {
  return host.switchToHttp().getResponse<{ locals: Record<string, unknown> }>();
}

function createHost(json: ReturnType<typeof vi.fn>, status: ReturnType<typeof vi.fn>) {
  const response = {
    headersSent: false,
    getHeader: vi.fn(),
    setHeader: vi.fn(),
    status,
    json,
  };

  return {
    switchToHttp: () => ({
      getRequest: () => ({ id: 'request-id' }),
      getResponse: () => response,
    }),
  } as unknown as ArgumentsHost;
}
