import { env } from './env';

const API_PREFIX = '/api/v1';
const BASE_URL = `${env.VITE_API_URL}${API_PREFIX}`;

interface ApiErrorBody {
  code?: string;
  message?: string;
  details?: unknown;
  requestId?: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string | undefined;
  readonly details: unknown;
  readonly requestId: string | undefined;
  readonly retryAfterSeconds: number | undefined;

  constructor(status: number, message: string, body?: ApiErrorBody, retryAfterSeconds?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = body?.code;
    this.details = body?.details;
    this.requestId = body?.requestId;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

interface Handlers {
  onUnauthorized?: (error: ApiError) => void;
  onForbidden?: (error: ApiError) => void;
  onRateLimited?: (error: ApiError) => void;
}

let handlers: Handlers = {};

export function setApiHandlers(next: Handlers) {
  handlers = next;
}

export interface ApiRequestOptions extends RequestInit {
  /**
   * Skip the global onUnauthorized / onForbidden handlers.
   * Use for calls where 401 is an expected answer (session probe, login attempt).
   */
  skipAuthHandlers?: boolean;
  /** Handle a 403 locally while preserving the global 401 session-expiry behavior. */
  skipForbiddenHandler?: boolean;
}

function parseRetryAfterSeconds(value: string | null): number | undefined {
  const retryAfter = value?.trim();
  if (!retryAfter) return undefined;

  const seconds = Number(retryAfter);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds);

  const retryAt = Date.parse(retryAfter);
  if (!Number.isFinite(retryAt)) return undefined;
  return Math.max(0, Math.ceil((retryAt - Date.now()) / 1000));
}

export async function apiFetch<T>(
  path: string,
  { skipAuthHandlers = false, skipForbiddenHandler = false, ...options }: ApiRequestOptions = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  const isFormData = options.body instanceof FormData;
  if (options.body && !isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      ...options,
      credentials: 'include', // httpOnly cookies
      headers,
    });
  } catch {
    throw new ApiError(0, 'Network error. Please check your connection.');
  }

  let data: unknown = null;
  let parseFailed = false;
  if (res.status !== 204) {
    try {
      data = await res.json();
    } catch {
      parseFailed = true;
    }
  }

  if (!res.ok) {
    const body = typeof data === 'object' && data !== null ? (data as ApiErrorBody) : undefined;
    // `message` is for logs/debugging only; the UI uses getErrorMessage().
    const error = new ApiError(
      res.status,
      body?.message ?? `Request failed (${String(res.status)})`,
      body,
      res.status === 429 ? parseRetryAfterSeconds(res.headers.get('Retry-After')) : undefined,
    );

    if (res.status === 429) handlers.onRateLimited?.(error);
    if (!skipAuthHandlers) {
      if (res.status === 401) handlers.onUnauthorized?.(error);
      if (res.status === 403 && !skipForbiddenHandler) handlers.onForbidden?.(error);
    }
    throw error;
  }

  if (parseFailed) {
    throw new ApiError(res.status, 'Invalid response from server.');
  }

  return data as T;
}
