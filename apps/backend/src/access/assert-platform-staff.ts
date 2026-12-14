/** Guards platform-only service operations against non-platform callers. */
import { ForbiddenException } from '@nestjs/common';
import { UserType } from '../generated/prisma/client.js';
import { API_ERROR } from '../common/errors/api-errors.js';
import type { AuthContext } from '../auth/types/auth-context.js';

/** Rejects any caller that is not PLATFORM_STAFF with 403 FORBIDDEN. */
export function assertPlatformStaff(actor: AuthContext): void {
  if (actor.userType !== UserType.PLATFORM_STAFF) {
    throw new ForbiddenException(API_ERROR.FORBIDDEN);
  }
}
