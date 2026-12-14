/** Implements authentication rules while leaving cookie and HTTP response handling to the controller. */
import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { SchoolStatus, UserStatus } from '../generated/prisma/client.js';
import { API_ERROR } from '../common/errors/api-errors.js';
import { AuthContextRepository } from './auth-context.repository.js';
import { PasswordService } from './services/password.service.js';
import { TokenService } from './services/token.service.js';
import { getPasswordPolicyViolations } from '../common/validators/password-policy.js';
import { normalizeSteamxId } from '../common/validators/steamx-id.js';
import { type AuthContext, toAuthContext } from './types/auth-context.js';
import { type AuthProfile, toAuthProfile } from './types/auth-profile.js';

export type LoginResult = {
  token: string;
  profile: AuthProfile;
};

/** Implements login and password-change business rules. */
@Injectable()
export class AuthService {
  constructor(
    private readonly users: AuthContextRepository,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AuthService.name);
  }

  // ─────────────────────────────────────────
  // Login
  // ─────────────────────────────────────────

  /**
   * Normalizes the login ID and authenticates an active account.
   * Returns a token and public profile; failed credentials or inactive accounts throw 401.
   */
  async login(rawSteamxId: string, password: string): Promise<LoginResult> {
    const steamxId = normalizeSteamxId(rawSteamxId);
    const user = await this.users.findLoginUser(steamxId);
    // Run Argon2 verification even when user is null so unknown IDs match real-user timing.
    const passwordMatches = await this.passwords.verify(user?.passwordHash ?? null, password);

    if (
      !user ||
      !passwordMatches ||
      user.status !== UserStatus.ACTIVE ||
      (user.schoolId !== null && user.school?.status !== SchoolStatus.ACTIVE)
    ) {
      this.logger.warn(
        { steamxId: steamxId.slice(0, 64), reason: 'invalid_credentials' },
        'Login failed',
      );
      throw new UnauthorizedException(API_ERROR.AUTHENTICATION_FAILED);
    }

    const token = await this.tokens.sign(user.id);
    const profile = toAuthProfile(toAuthContext(user));

    this.logger.info({ userId: user.id, schoolId: user.schoolId }, 'Login successful');
    return { token, profile };
  }

  // ─────────────────────────────────────────
  // Change password
  // ─────────────────────────────────────────

  /**
   * Verifies and replaces the caller's password and passwordChangedAt, then issues a fresh token.
   * Throws 401 AUTHENTICATION_FAILED or 400 (INVALID_CURRENT_PASSWORD, PASSWORD_REUSED, PASSWORD_POLICY).
   */
  async changePassword(
    auth: AuthContext,
    currentPassword: string,
    newPassword: string,
  ): Promise<LoginResult> {
    const credentials = await this.users.findCredentials(auth.userId);
    if (!credentials) {
      throw new UnauthorizedException(API_ERROR.AUTHENTICATION_FAILED);
    }

    const currentPasswordMatches = await this.passwords.verify(
      credentials.passwordHash,
      currentPassword,
    );
    if (!currentPasswordMatches) {
      // Repeated failures from one session indicate password guessing; keep them visible.
      this.logger.warn(
        { userId: auth.userId, reason: 'invalid_current_password' },
        'Password change failed',
      );
      throw new BadRequestException({
        ...API_ERROR.INVALID_CURRENT_PASSWORD,
      });
    }

    if (newPassword === currentPassword) {
      throw new BadRequestException({
        ...API_ERROR.PASSWORD_REUSED,
      });
    }

    this.validateNewPassword(newPassword, credentials.steamxId);
    const passwordHash = await this.passwords.hash(newPassword);
    await this.users.updatePassword(auth.userId, passwordHash, false);
    this.logger.info({ userId: auth.userId }, 'Password change successful');

    const profile = toAuthProfile({ ...auth, mustChangePassword: false });
    return { token: await this.tokens.sign(auth.userId), profile };
  }

  // ─────────────────────────────────────────
  // Helpers
  // ─────────────────────────────────────────

  /** Rejects a password that violates the configured policy for the supplied account ID. */
  private validateNewPassword(password: string, steamxId: string): void {
    const violations = getPasswordPolicyViolations(password, steamxId);
    if (violations.length > 0) {
      throw new BadRequestException({ ...API_ERROR.PASSWORD_POLICY, details: violations });
    }
  }
}
