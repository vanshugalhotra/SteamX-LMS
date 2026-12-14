import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { AUTH_COOKIE_NAME } from '../auth/auth.constants.js';
import { TokenService } from '../auth/services/token.service.js';
import { validateEnv, type Env } from '../config/env.schema.js';
import { getClientIp, getLoginTracker, getSessionUserId } from './request.js';

const TEST_SECRET = 'test-auth-secret-with-at-least-thirty-two-characters';

describe('throttling request helpers', () => {
  it('verifies a valid session once and memoizes the request identity', async () => {
    const tokens = createTokenService();
    const token = await tokens.sign('user-id');
    const verify = vi.spyOn(tokens, 'verify');
    const request = {
      cookies: { [AUTH_COOKIE_NAME]: token },
    } as unknown as Request;

    const first = getSessionUserId(request, tokens);
    const second = getSessionUserId(request, tokens);

    expect(first).toBe(second);
    await expect(first).resolves.toBe('user-id');
    expect(verify).toHaveBeenCalledTimes(1);
  });

  it('treats a malformed session cookie as anonymous without throwing', async () => {
    const tokens = createTokenService();
    const request = {
      cookies: { [AUTH_COOKIE_NAME]: 'not-a-token' },
    } as unknown as Request;

    await expect(getSessionUserId(request, tokens)).resolves.toBeUndefined();
  });

  it('uses only validated normalized IDs in login tracker keys', () => {
    expect(
      getLoginTracker({ ip: '198.51.100.1', body: { steamxId: '  abc123  ' } } as Request),
    ).toBe('ABC123:198.51.100.1');
    expect(getLoginTracker({ ip: '198.51.100.1', body: { steamxId: 123 } } as Request)).toBe(
      '198.51.100.1',
    );
    expect(
      getLoginTracker({
        ip: '198.51.100.1',
        body: { steamxId: 'A'.repeat(33) },
      } as Request),
    ).toBe('198.51.100.1');
  });

  it('normalizes IPv6 addresses to /64 and unwraps IPv4-mapped IPv6 addresses', () => {
    expect(getClientIp({ ip: '2001:db8:abcd:0012::1' } as Request)).toBe('2001:db8:abcd:12::/64');
    expect(getClientIp({ ip: '2001:db8:abcd:12:ffff::42' } as Request)).toBe(
      '2001:db8:abcd:12::/64',
    );
    expect(getClientIp({ ip: '::ffff:198.51.100.1' } as Request)).toBe('198.51.100.1');
    expect(getClientIp({ ip: '::1' } as Request)).toBe('::1');
    expect(getClientIp({ socket: { remoteAddress: '2001:db8::1' } } as Request)).toBe(
      '2001:db8::/64',
    );
    expect(getClientIp({ socket: {} } as Request)).toBe('unknown');
    expect(
      getLoginTracker({
        ip: '2001:db8:abcd:12:dead:beef::99',
        body: { steamxId: 'abc123' },
      } as Request),
    ).toBe('ABC123:2001:db8:abcd:12::/64');
  });
});

function createTokenService(): TokenService {
  const config = new ConfigService<Env, true>(
    validateEnv({
      AUTH_JWT_SECRET: TEST_SECRET,
      DATABASE_URL: 'postgresql://test:test@localhost:5432/steamx_test',
    }),
  );
  return new TokenService(config);
}
