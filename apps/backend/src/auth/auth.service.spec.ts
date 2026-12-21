import { Test } from '@nestjs/testing';
import { PinoLogger } from 'nestjs-pino';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import { UserStatus, UserType } from '../generated/prisma/client.js';
import { AuthContextRepository } from './auth-context.repository.js';
import { AuthService } from './auth.service.js';
import { PasswordService } from './services/password.service.js';
import { TokenService } from './services/token.service.js';
import type { AuthContext } from './types/auth-context.js';

const LOGIN_PASSWORD = 'sensitive-test-password';
const SESSION_TOKEN = 'sensitive-test-token';

describe('AuthService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('does dummy verification for unknown users and logs no credential values', async () => {
    const findLoginUser = vi.fn().mockResolvedValue(null);
    const verify = vi.fn().mockResolvedValue(false);
    const sign = vi.fn();
    const logger = { setContext: vi.fn(), info: vi.fn(), warn: vi.fn() };
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: AuthContextRepository, useValue: { findLoginUser } },
        { provide: PasswordService, useValue: { verify } },
        { provide: TokenService, useValue: { sign } },
        { provide: PinoLogger, useValue: logger },
      ],
    }).compile();
    const service = moduleRef.get(AuthService);
    const rawSteamxId = 'x'.repeat(70);

    await expect(service.login(rawSteamxId, LOGIN_PASSWORD)).rejects.toThrow(
      'Invalid or expired authentication token',
    );

    expect(findLoginUser).toHaveBeenCalledWith(rawSteamxId.toUpperCase());
    expect(verify).toHaveBeenCalledWith(null, LOGIN_PASSWORD);
    expect(logger.warn).toHaveBeenCalledWith(
      { userId: null, reason: 'invalid_credentials' },
      'Login failed',
    );
    const loggedArgs = JSON.stringify([...logger.info.mock.calls, ...logger.warn.mock.calls]);
    expect(loggedArgs).not.toContain(LOGIN_PASSWORD);
    expect(loggedArgs).not.toContain(SESSION_TOKEN);
    await moduleRef.close();
  });

  it('does not log the typed ID when a password is typed into the ID box', async () => {
    const typedPassword = 'Testing-password-1';
    const logger = { setContext: vi.fn(), info: vi.fn(), warn: vi.fn() };
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: AuthContextRepository,
          useValue: { findLoginUser: vi.fn().mockResolvedValue(null) },
        },
        { provide: PasswordService, useValue: { verify: vi.fn().mockResolvedValue(false) } },
        { provide: TokenService, useValue: { sign: vi.fn() } },
        { provide: PinoLogger, useValue: logger },
      ],
    }).compile();
    const service = moduleRef.get(AuthService);

    await expect(service.login(typedPassword, 'anything')).rejects.toThrow(UnauthorizedException);

    const loggedArgs = JSON.stringify(logger.warn.mock.calls).toUpperCase();
    expect(loggedArgs).not.toContain(typedPassword.toUpperCase());
    await moduleRef.close();
  });

  it('logs only account identifiers after a successful login', async () => {
    const user = {
      id: 'user-123',
      steamxId: 'ADM123',
      name: 'Admin',
      passwordHash: 'password-hash',
      status: UserStatus.ACTIVE,
      userType: UserType.PLATFORM_STAFF,
      schoolId: null,
      mustChangePassword: false,
      role: { key: 'admin' },
      school: null,
    };
    const logger = { setContext: vi.fn(), info: vi.fn(), warn: vi.fn() };
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: AuthContextRepository,
          useValue: { findLoginUser: vi.fn().mockResolvedValue(user) },
        },
        { provide: PasswordService, useValue: { verify: vi.fn().mockResolvedValue(true) } },
        { provide: TokenService, useValue: { sign: vi.fn().mockResolvedValue(SESSION_TOKEN) } },
        { provide: PinoLogger, useValue: logger },
      ],
    }).compile();
    const service = moduleRef.get(AuthService);

    await expect(service.login('adm123', LOGIN_PASSWORD)).resolves.toEqual({
      token: SESSION_TOKEN,
      profile: {
        id: 'user-123',
        steamxId: 'ADM123',
        name: 'Admin',
        roleKey: 'admin',
        userType: UserType.PLATFORM_STAFF,
        schoolId: null,
        mustChangePassword: false,
      },
    });
    expect(logger.info).toHaveBeenCalledWith(
      { userId: 'user-123', schoolId: null },
      'Login successful',
    );
    const loggedArgs = JSON.stringify([...logger.info.mock.calls, ...logger.warn.mock.calls]);
    expect(loggedArgs).not.toContain(LOGIN_PASSWORD);
    expect(loggedArgs).not.toContain(SESSION_TOKEN);
    await moduleRef.close();
  });

  it('does not log passwords or tokens during password changes', async () => {
    const currentPassword = 'Current password for test 2026!';
    const newPassword = 'New password for test 2026!';
    const findCredentials = vi.fn().mockResolvedValue({
      steamxId: 'AUTH123',
      passwordHash: 'stored-hash',
    });
    const updatePassword = vi.fn();
    const logger = { setContext: vi.fn(), info: vi.fn(), warn: vi.fn() };
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: AuthContextRepository,
          useValue: { findCredentials, updatePassword },
        },
        {
          provide: PasswordService,
          useValue: {
            verify: vi.fn().mockResolvedValue(true),
            hashNewPassword: vi.fn().mockResolvedValue('new-stored-hash'),
          },
        },
        { provide: TokenService, useValue: { sign: vi.fn().mockResolvedValue(SESSION_TOKEN) } },
        { provide: PinoLogger, useValue: logger },
      ],
    }).compile();
    const service = moduleRef.get(AuthService);
    const actor: AuthContext = {
      userId: 'actor-user',
      steamxId: 'ADM123',
      name: 'Admin',
      roleKey: 'admin',
      userType: UserType.PLATFORM_STAFF,
      schoolId: null,
      mustChangePassword: true,
    };

    await service.changePassword(actor, currentPassword, newPassword);

    expect(updatePassword).toHaveBeenCalledWith(actor.userId, 'new-stored-hash', false);
    expect(logger.info).toHaveBeenCalledWith(
      { userId: actor.userId },
      'Password change successful',
    );
    const loggedArgs = JSON.stringify([...logger.info.mock.calls, ...logger.warn.mock.calls]);
    expect(loggedArgs).not.toContain(currentPassword);
    expect(loggedArgs).not.toContain(newPassword);
    expect(loggedArgs).not.toContain(SESSION_TOKEN);
    await moduleRef.close();
  });

  it('logs a failed current-password check without the submitted passwords', async () => {
    const currentPassword = 'Wrong current password 2026!';
    const newPassword = 'New password for test 2026!';
    const updatePassword = vi.fn();
    const logger = { setContext: vi.fn(), info: vi.fn(), warn: vi.fn() };
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: AuthContextRepository,
          useValue: {
            findCredentials: vi.fn().mockResolvedValue({ steamxId: 'AUTH123', passwordHash: 'h' }),
            updatePassword,
          },
        },
        { provide: PasswordService, useValue: { verify: vi.fn().mockResolvedValue(false) } },
        { provide: TokenService, useValue: { sign: vi.fn() } },
        { provide: PinoLogger, useValue: logger },
      ],
    }).compile();
    const service = moduleRef.get(AuthService);
    const auth: AuthContext = {
      userId: 'guessing-user',
      steamxId: 'AUTH123',
      name: 'Guessing User',
      roleKey: 'teacher',
      userType: UserType.SCHOOL_STAFF,
      schoolId: 'school-123',
      mustChangePassword: false,
    };

    await expect(service.changePassword(auth, currentPassword, newPassword)).rejects.toMatchObject({
      response: { code: 'INVALID_CURRENT_PASSWORD' },
    });

    expect(updatePassword).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledWith(
      { userId: auth.userId, reason: 'invalid_current_password' },
      'Password change failed',
    );
    const loggedArgs = JSON.stringify(logger.warn.mock.calls);
    expect(loggedArgs).not.toContain(currentPassword);
    expect(loggedArgs).not.toContain(newPassword);
    await moduleRef.close();
  });

  it('rejects a password change if the authenticated user no longer exists', async () => {
    const findCredentials = vi.fn().mockResolvedValue(null);
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: AuthContextRepository,
          useValue: {
            findCredentials,
            updatePassword: vi.fn(),
          },
        },
        { provide: PasswordService, useValue: { verify: vi.fn(), hashNewPassword: vi.fn() } },
        { provide: TokenService, useValue: { sign: vi.fn() } },
        { provide: PinoLogger, useValue: { setContext: vi.fn(), info: vi.fn(), warn: vi.fn() } },
      ],
    }).compile();
    const service = moduleRef.get(AuthService);
    const auth: AuthContext = {
      userId: 'deleted-user',
      steamxId: 'AUTH123',
      name: 'Deleted User',
      roleKey: 'student',
      userType: UserType.STUDENT,
      schoolId: 'school-123',
      mustChangePassword: true,
    };

    await expect(service.changePassword(auth, 'current password', 'new password')).rejects.toThrow(
      UnauthorizedException,
    );
    expect(findCredentials).toHaveBeenCalledWith(auth.userId);
    await moduleRef.close();
  });
});
