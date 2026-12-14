import { createHash } from 'node:crypto';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import type { ThrottlerGetTrackerFunction } from '@nestjs/throttler';
import { AuthModule } from '../auth/auth.module.js';
import { TokenService } from '../auth/services/token.service.js';
import type { Env } from '../config/env.schema.js';
import {
  getHttpRequest,
  getClientIp,
  getLoginTracker,
  getSessionUserId,
  isChangePasswordRequest,
  isLoginRequest,
  THROTTLE_WINDOW_MS,
} from './request.js';

@Module({
  imports: [
    AuthModule,
    ThrottlerModule.forRootAsync({
      imports: [AuthModule],
      inject: [ConfigService, TokenService],
      useFactory: (config: ConfigService<Env, true>, tokens: TokenService) => {
        const getUserId = (context: Parameters<ThrottlerGetTrackerFunction>[1]) =>
          getSessionUserId(getHttpRequest(context), tokens);
        const getIp: ThrottlerGetTrackerFunction = (_request, context) =>
          getClientIp(getHttpRequest(context));
        const generateKey = (
          _context: Parameters<ThrottlerGetTrackerFunction>[1],
          tracker: string,
          name: string,
        ) => createHash('sha256').update(`${name}:${tracker}`).digest('hex');

        return {
          generateKey,
          throttlers: [
            {
              name: 'user',
              ttl: THROTTLE_WINDOW_MS,
              limit: config.get('THROTTLE_USER_PER_MIN', { infer: true }),
              skipIf: async (context) => (await getUserId(context)) === undefined,
              getTracker: async (_request, context) => {
                const userId = await getUserId(context);
                return userId ?? getClientIp(getHttpRequest(context));
              },
            },
            {
              name: 'ip',
              ttl: THROTTLE_WINDOW_MS,
              limit: config.get('THROTTLE_IP_PER_MIN', { infer: true }),
              skipIf: async (context) => (await getUserId(context)) !== undefined,
              getTracker: getIp,
            },
            {
              name: 'login',
              ttl: THROTTLE_WINDOW_MS,
              limit: config.get('THROTTLE_LOGIN_PER_MIN', { infer: true }),
              skipIf: (context) => !isLoginRequest(context) && !isChangePasswordRequest(context),
              getTracker: async (_request, context) => {
                if (isLoginRequest(context)) {
                  return getLoginTracker(getHttpRequest(context));
                }
                const userId = await getUserId(context);
                return `change-password:${userId ?? getClientIp(getHttpRequest(context))}`;
              },
            },
          ],
        };
      },
    }),
  ],
  providers: [ThrottlerGuard],
  exports: [ThrottlerGuard],
})
export class ThrottlingModule {}
