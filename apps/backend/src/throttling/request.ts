import type { ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { AUTH_COOKIE_NAME, AUTH_LOGIN_ROUTE_PATH } from '../auth/auth.constants.js';
import type { TokenService } from '../auth/services/token.service.js';
import { isValidSteamxId, normalizeSteamxId } from '../common/validators/steamx-id.js';

export const THROTTLE_WINDOW_MS = 60_000;

export function getHttpRequest(context: ExecutionContext): Request {
  return context.switchToHttp().getRequest<Request>();
}

export function isLoginRequest(context: ExecutionContext): boolean {
  return getHttpRequest(context).path === AUTH_LOGIN_ROUTE_PATH;
}

export function getClientIp(request: Request): string {
  return request.ip ?? request.socket.remoteAddress ?? 'unknown';
}

export function getSessionUserId(
  request: Request,
  tokens: TokenService,
): Promise<string | undefined> {
  request.rateLimitSessionUserId ??= (async () => {
    try {
      const token = request.cookies?.[AUTH_COOKIE_NAME];
      if (typeof token !== 'string' || token.length === 0) {
        return undefined;
      }
      return (await tokens.verify(token)).userId;
    } catch {
      return undefined;
    }
  })();
  return request.rateLimitSessionUserId;
}

export function getLoginTracker(request: Request): string {
  const body: unknown = request.body;
  const ip = getClientIp(request);
  if (typeof body !== 'object' || body === null || !('steamxId' in body)) {
    return ip;
  }

  const steamxId = body.steamxId;
  if (typeof steamxId !== 'string') {
    return ip;
  }
  const normalizedSteamxId = normalizeSteamxId(steamxId);
  if (!isValidSteamxId(normalizedSteamxId)) {
    return ip;
  }
  return `${normalizedSteamxId}:${ip}`;
}
