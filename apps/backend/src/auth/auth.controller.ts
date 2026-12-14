/** Exposes cookie-based session routes and maps AuthService outcomes to HTTP responses. */
import { Controller, Body, Get, HttpCode, HttpStatus, Post, Res } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { AuthenticatedOnly } from './decorators/authenticated-only.decorator.js';
import { AllowWhenPasswordChangeRequired } from './decorators/allow-when-password-change-required.decorator.js';
import { CurrentAuth } from './decorators/current-auth.decorator.js';
import { Public } from './decorators/public.decorator.js';
import { AuthService } from './auth.service.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { LoginDto } from './dto/login.dto.js';
import type { AuthContext } from './types/auth-context.js';
import { AuthProfile, toAuthProfile } from './types/auth-profile.js';
import { TokenService } from './services/token.service.js';
import { AUTH_CONTROLLER_PATH, AUTH_LOGIN_PATH } from './auth.constants.js';

/** Exposes session endpoints and translates AuthService results into cookie-based HTTP responses. */
@ApiTags('Authentication')
@ApiTooManyRequestsResponse({ description: 'Too many requests.' })
@Controller({ path: AUTH_CONTROLLER_PATH })
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly tokens: TokenService,
  ) {}

  // ─────────────────────────────────────────
  // POST /auth/login — Log in
  // ─────────────────────────────────────────

  /**
   * Public login route: issues an httpOnly session cookie with Cache-Control: no-store.
   * Throws 401 AUTHENTICATION_FAILED on bad credentials or inactive user/school.
   */
  @Public()
  @Post(AUTH_LOGIN_PATH)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Log in with a SteamX ID and password' })
  @ApiOkResponse({
    description: 'Returns the profile and sets the session cookie.',
    type: AuthProfile,
  })
  @ApiUnauthorizedResponse({ description: 'Invalid credentials.' })
  @ApiBadRequestResponse({ description: 'Invalid request body.' })
  @ApiForbiddenResponse({
    description: 'The request Origin is not allowed.',
  })
  @ApiInternalServerErrorResponse({
    description: 'An unexpected server error occurred.',
  })
  async login(
    @Body() body: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthProfile> {
    response.setHeader('Cache-Control', 'no-store');
    const { token, profile } = await this.auth.login(body.steamxId, body.password);
    const { name, ...cookieOptions } = this.tokens.cookieOptions();
    response.cookie(name, token, cookieOptions);
    return profile;
  }

  // ─────────────────────────────────────────
  // POST /auth/logout — Log out
  // ─────────────────────────────────────────

  /**
   * Clears the caller's browser cookie (allowed when mustChangePassword is true);
   * does not revoke an already-copied JWT.
   */
  @AuthenticatedOnly()
  @AllowWhenPasswordChangeRequired()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiCookieAuth('cookieAuth')
  @ApiOperation({ summary: 'Log out and clear the session cookie' })
  @ApiNoContentResponse({ description: 'Session cookie cleared.' })
  @ApiUnauthorizedResponse({
    description: 'Session is invalid or missing.',
  })
  @ApiForbiddenResponse({
    description: 'The request Origin is not allowed.',
  })
  @ApiInternalServerErrorResponse({
    description: 'An unexpected server error occurred.',
  })
  logout(@Res({ passthrough: true }) response: Response): void {
    const { name, httpOnly, secure, sameSite, path } = this.tokens.cookieOptions();
    response.clearCookie(name, { httpOnly, secure, sameSite, path });
  }

  // ─────────────────────────────────────────
  // GET /auth/me — Current profile
  // ─────────────────────────────────────────

  /** Returns the current request's database-backed profile without caching it. */
  @AuthenticatedOnly()
  @AllowWhenPasswordChangeRequired()
  @Get('me')
  @ApiCookieAuth('cookieAuth')
  @ApiOperation({ summary: 'Get the current authenticated profile' })
  @ApiOkResponse({ description: 'Returns the current profile.', type: AuthProfile })
  @ApiUnauthorizedResponse({
    description: 'Session is invalid or missing.',
  })
  @ApiInternalServerErrorResponse({
    description: 'An unexpected server error occurred.',
  })
  getMe(
    @CurrentAuth() authContext: AuthContext,
    @Res({ passthrough: true }) response: Response,
  ): AuthProfile {
    response.setHeader('Cache-Control', 'no-store');
    return toAuthProfile(authContext);
  }

  // ─────────────────────────────────────────
  // POST /auth/change-password — Change password
  // ─────────────────────────────────────────

  /**
   * Updates password and passwordChangedAt, clears mustChangePassword, and sets a new no-store cookie.
   * Allowed when mustChangePassword is true; throws 400 on invalid current/new password.
   */
  @AuthenticatedOnly()
  @AllowWhenPasswordChangeRequired()
  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth('cookieAuth')
  @ApiOperation({ summary: 'Change the current user password' })
  @ApiOkResponse({
    description: 'Returns the updated profile and refreshes the session.',
    type: AuthProfile,
  })
  @ApiBadRequestResponse({
    description: 'Current password is incorrect or new password is invalid.',
  })
  @ApiUnauthorizedResponse({
    description: 'Session is invalid or missing.',
  })
  @ApiForbiddenResponse({
    description: 'The request Origin is not allowed.',
  })
  @ApiInternalServerErrorResponse({
    description: 'An unexpected server error occurred.',
  })
  async changePassword(
    @CurrentAuth() authContext: AuthContext,
    @Body() body: ChangePasswordDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthProfile> {
    response.setHeader('Cache-Control', 'no-store');
    const { token, profile } = await this.auth.changePassword(
      authContext,
      body.currentPassword,
      body.newPassword,
    );
    const { name, ...cookieOptions } = this.tokens.cookieOptions();
    response.cookie(name, token, cookieOptions);
    return profile;
  }
}
