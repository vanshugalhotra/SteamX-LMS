import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { UserType } from '../../src/generated/prisma/client.js';
import { AUTH_COOKIE_NAME, AUTH_LOGIN_ROUTE_PATH } from '../../src/auth/auth.constants.js';
import { PasswordService } from '../../src/auth/services/password.service.js';
import { TokenService } from '../../src/auth/services/token.service.js';
import { validateEnv, type Env } from '../../src/config/env.schema.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { createTestUser } from '../support/factories/fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { cleanupFixtures } from '../support/setup/cleanup.js';
import { setClientIp } from '../support/client-ip.js';

const TEST_PASSWORD = 'Throttle e2e password 2026!';
const USER_LIMIT = 2;
const IP_LIMIT = 6;
const LOGIN_LIMIT = 2;

describe('request rate limiting (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let tokens: TokenService;
  let passwords: PasswordService;
  let origin: string;
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    const environment = validateEnv({
      ...process.env,
      NODE_ENV: 'test',
      SWAGGER_ENABLED: 'true',
      THROTTLE_USER_PER_MIN: String(USER_LIMIT),
      THROTTLE_IP_PER_MIN: String(IP_LIMIT),
      THROTTLE_LOGIN_PER_MIN: String(LOGIN_LIMIT),
    });
    app = await createTestApp(undefined, undefined, environment);
    prisma = app.get(PrismaService);
    tokens = app.get(TokenService);
    passwords = app.get(PasswordService);
    const config = app.get<ConfigService<Env, true>>(ConfigService);
    const configuredOrigin = config.get('CORS_ORIGINS', { infer: true })[0];
    if (!configuredOrigin) {
      throw new Error('Rate limiting E2E tests require a configured CORS_ORIGINS entry.');
    }
    origin = configuredOrigin;
  });

  afterAll(async () => {
    if (app) {
      await cleanupFixtures(prisma, createdUserIds, [], []);
      await app.close();
    }
  });

  function login(steamxId: unknown, ip: string) {
    return setClientIp(
      request(app.getHttpServer()).post(AUTH_LOGIN_ROUTE_PATH).set('Origin', origin),
      ip,
    ).send({ steamxId, password: TEST_PASSWORD });
  }

  function profile(cookie: string, ip: string) {
    return setClientIp(
      request(app.getHttpServer()).get('/api/v1/auth/me').set('Cookie', cookie),
      ip,
    );
  }

  it('limits one SteamX ID per IP while keeping other IDs and IPs independent', async () => {
    const sameId = 'RATEUSER1';
    const sharedIp = '198.51.100.11';

    await login(sameId, sharedIp).expect(401);
    await login(sameId, sharedIp).expect(401);
    const blocked = await login(sameId, sharedIp).expect(429);
    expect(blocked.headers['retry-after']).toMatch(/^\d+$/);
    expect(blocked.headers['access-control-expose-headers']).toContain('X-Request-Id');
    expect(blocked.headers['access-control-expose-headers']).toContain('Retry-After');
    expect(blocked.body).toMatchObject({
      statusCode: 429,
      code: 'TOO_MANY_REQUESTS',
      requestId: blocked.headers['x-request-id'],
    });

    await login(sameId, '198.51.100.12').expect(401);
    await login('RATEUSER2', sharedIp).expect(401);
  });

  it.each(['/api/v1/auth/login/', '/API/V1/AUTH/LOGIN'])(
    'applies the login limit to route variant %s',
    async (path) => {
      const ip = path.endsWith('/') ? '198.51.100.15' : '198.51.100.16';
      await login('VARIANT1', ip).expect(401);
      await login('VARIANT1', ip).expect(401);
      const blocked = await setClientIp(
        request(app.getHttpServer()).post(path).set('Origin', origin),
        ip,
      )
        .send({ steamxId: 'VARIANT1', password: TEST_PASSWORD })
        .expect(429);

      expect(blocked.body.code).toBe('TOO_MANY_REQUESTS');
    },
  );

  it('stops login spraying at the per-IP limit and never throttles health checks', async () => {
    const ip = '198.51.100.21';
    for (let attempt = 0; attempt < IP_LIMIT; attempt += 1) {
      await login(`SPRAY${attempt}X`, ip).expect(401);
    }
    const blocked = await login('SPRAYLAST', ip).expect(429);
    expect(blocked.body.code).toBe('TOO_MANY_REQUESTS');
    expect(blocked.headers['retry-after']).toMatch(/^\d+$/);

    for (let attempt = 0; attempt < IP_LIMIT + 2; attempt += 1) {
      await setClientIp(request(app.getHttpServer()).get('/health/live'), ip).expect(200);
      await setClientIp(request(app.getHttpServer()).get('/health/ready'), ip).expect(200);
    }
  });

  it('uses separate authenticated user counters and does not charge those requests to IP', async () => {
    const passwordHash = 'not-used-by-session-validation';
    const users = await prisma.$transaction(async (tx) => {
      const first = await createTestUser(tx, {
        userType: UserType.PLATFORM_STAFF,
        name: 'Rate Limit User One',
        passwordHash,
        steamxId: `RATE${randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase()}`,
      });
      const second = await createTestUser(tx, {
        userType: UserType.PLATFORM_STAFF,
        name: 'Rate Limit User Two',
        passwordHash,
        steamxId: `RATE${randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase()}`,
      });
      return [first, second];
    });
    createdUserIds.push(...users.map(({ id }) => id));
    const sharedIp = '198.51.100.31';
    const cookies = await Promise.all(
      users.map(async ({ id }) => `${AUTH_COOKIE_NAME}=${await tokens.sign(id)}`),
    );

    for (const cookie of cookies) {
      await profile(cookie, sharedIp).expect(200);
      await profile(cookie, sharedIp).expect(200);
      const blocked = await profile(cookie, sharedIp).expect(429);
      expect(blocked.body.code).toBe('TOO_MANY_REQUESTS');
    }

    for (let attempt = 0; attempt < IP_LIMIT; attempt += 1) {
      await login(`AUTHIP${attempt}X`, sharedIp).expect(401);
    }
    await login('AUTHIPLAST', sharedIp).expect(429);
  });

  it.each([
    ['invalid', 'not.a.valid.token'],
    ['garbage', 'garbage'],
  ])('charges an %s cookie to the IP counter', async (_label, token) => {
    const ip = `198.51.100.${40 + token.length}`;
    const cookie = `${AUTH_COOKIE_NAME}=${token}`;
    for (let attempt = 0; attempt < IP_LIMIT; attempt += 1) {
      await profile(cookie, ip).expect(401);
    }
    const blocked = await profile(cookie, ip).expect(429);
    expect(blocked.body.code).toBe('TOO_MANY_REQUESTS');
  });

  it('charges an expired session cookie to the IP counter', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2020-01-01T00:00:00.000Z'));
    const expiredToken = await tokens.sign('expired-session-user');
    vi.useRealTimers();

    const ip = '198.51.100.51';
    const cookie = `${AUTH_COOKIE_NAME}=${expiredToken}`;
    for (let attempt = 0; attempt < IP_LIMIT; attempt += 1) {
      await profile(cookie, ip).expect(401);
    }
    const blocked = await profile(cookie, ip).expect(429);
    expect(blocked.body.code).toBe('TOO_MANY_REQUESTS');
  });

  it('uses an IP-only login key for a non-string SteamX ID', async () => {
    const ip = '198.51.100.61';
    const first = await login(null, ip);
    const second = await login(null, ip);
    expect([first.status, second.status]).toEqual([400, 400]);
    const blocked = await login(null, ip).expect(429);
    expect(blocked.body.code).toBe('TOO_MANY_REQUESTS');
  });

  it('uses an IP-only login key for different overlong SteamX IDs', async () => {
    const ip = '198.51.100.62';
    await login('A'.repeat(33), ip).expect(401);
    await login('B'.repeat(34), ip).expect(401);
    const blocked = await login('C'.repeat(35), ip).expect(429);
    expect(blocked.body.code).toBe('TOO_MANY_REQUESTS');
  });

  it('does no database work or password verification after the login limit is reached', async () => {
    const poolQuery = vi.spyOn(Pool.prototype, 'query');
    const poolConnect = vi.spyOn(Pool.prototype, 'connect');
    const verify = vi.spyOn(passwords, 'verify');
    const ip = '198.51.100.71';

    try {
      await login('NOQUERY1', ip).expect(401);
      await login('NOQUERY1', ip).expect(401);
      poolQuery.mockClear();
      poolConnect.mockClear();
      verify.mockClear();

      const blocked = await login('NOQUERY1', ip).expect(429);

      expect(blocked.body.code).toBe('TOO_MANY_REQUESTS');
      expect(poolQuery).not.toHaveBeenCalled();
      expect(poolConnect).not.toHaveBeenCalled();
      expect(verify).not.toHaveBeenCalled();
    } finally {
      poolQuery.mockRestore();
      poolConnect.mockRestore();
      verify.mockRestore();
    }
  });

  it('groups rotating IPv6 addresses within the same /64 subnet for login and IP limits', async () => {
    await login('IPV6USER1', '2001:db8:1:2::1').expect(401);
    await login('IPV6USER1', '2001:db8:1:2::2').expect(401);
    const blockedLogin = await login('IPV6USER1', '2001:db8:1:2:dead:beef::3').expect(429);
    expect(blockedLogin.body.code).toBe('TOO_MANY_REQUESTS');

    await login('IPV6USER1', '2001:db8:1:99::1').expect(401);

    for (let attempt = 0; attempt < IP_LIMIT; attempt += 1) {
      await login(`IPV6SPRAY${attempt}`, `2001:db8:3:4::${attempt + 1}`).expect(401);
    }
    const blockedIp = await login('IPV6SPRAYLAST', '2001:db8:3:4:abcd::99').expect(429);
    expect(blockedIp.body.code).toBe('TOO_MANY_REQUESTS');
  });

  it('publishes Swagger 429 responses for throttled API endpoints and excludes health checks', async () => {
    const docs = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const paths = docs.body.paths as Record<
      string,
      Record<string, { responses?: Record<string, unknown> }>
    >;

    expect(paths['/api/v1/auth/login']?.post?.responses?.['429']).toBeDefined();
    expect(paths['/api/v1/auth/change-password']?.post?.responses?.['429']).toBeDefined();
    expect(paths['/api/v1/users']?.get?.responses?.['429']).toBeDefined();
    expect(paths['/health/live']?.get?.responses?.['429']).toBeUndefined();
  });
});

describe('change-password rate limiting (e2e)', () => {
  // The user bucket is deliberately higher than the credential bucket so a 429 proves the
  // credential limit applies to current-password checks, not only the general per-user limit.
  const GENEROUS_USER_LIMIT = 50;
  const CREDENTIAL_LIMIT = 2;
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let tokens: TokenService;
  let passwords: PasswordService;
  let origin: string;
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    const environment = validateEnv({
      ...process.env,
      NODE_ENV: 'test',
      THROTTLE_USER_PER_MIN: String(GENEROUS_USER_LIMIT),
      THROTTLE_LOGIN_PER_MIN: String(CREDENTIAL_LIMIT),
    });
    app = await createTestApp(undefined, undefined, environment);
    prisma = app.get(PrismaService);
    tokens = app.get(TokenService);
    passwords = app.get(PasswordService);
    const config = app.get<ConfigService<Env, true>>(ConfigService);
    const configuredOrigin = config.get('CORS_ORIGINS', { infer: true })[0];
    if (!configuredOrigin) {
      throw new Error('Rate limiting E2E tests require a configured CORS_ORIGINS entry.');
    }
    origin = configuredOrigin;
  });

  afterAll(async () => {
    if (app) {
      await cleanupFixtures(prisma, createdUserIds, [], []);
      await app.close();
    }
  });

  async function createSessionCookie(): Promise<string> {
    const passwordHash = await passwords.hash(TEST_PASSWORD);
    const user = await prisma.$transaction((tx) =>
      createTestUser(tx, {
        userType: UserType.PLATFORM_STAFF,
        name: 'Password Change Throttle User',
        passwordHash,
        steamxId: `PWD${randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase()}`,
      }),
    );
    createdUserIds.push(user.id);
    return `${AUTH_COOKIE_NAME}=${await tokens.sign(user.id)}`;
  }

  function changePassword(cookie: string, ip: string) {
    return setClientIp(
      request(app.getHttpServer())
        .post('/api/v1/auth/change-password')
        .set('Origin', origin)
        .set('Cookie', cookie),
      ip,
    ).send({ currentPassword: 'Wrong current password 1!', newPassword: 'Next password 2026!' });
  }

  it('limits current-password guesses per session user at the credential limit', async () => {
    const ip = '198.51.100.81';
    const cookie = await createSessionCookie();

    await changePassword(cookie, ip).expect(400);
    await changePassword(cookie, ip).expect(400);
    const blocked = await changePassword(cookie, ip).expect(429);
    expect(blocked.body.code).toBe('TOO_MANY_REQUESTS');

    const otherUserCookie = await createSessionCookie();
    await changePassword(otherUserCookie, ip).expect(400);
  });
});
