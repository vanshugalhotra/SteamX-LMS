/** Shared rules for deciding which school-owned records a caller may access. */
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { UserType } from '../generated/prisma/client.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import { API_ERROR } from '../common/errors/api-errors.js';

/**
 * Resolves which school's data a caller may access.
 * Platform staff may request any school; school users are fixed to their own school.
 * A mismatch returns 404 so callers cannot discover whether a foreign school exists.
 * Returns the selected school ID, or undefined for platform-wide scope.
 */
export function resolveSchoolScope(
  auth: AuthContext,
  requestedSchoolId?: string,
): string | undefined {
  if (auth.userType === UserType.PLATFORM_STAFF) {
    // No requested ID means platform staff can query across schools.
    return requestedSchoolId;
  }

  if (
    auth.schoolId === null ||
    (requestedSchoolId !== undefined && requestedSchoolId !== auth.schoolId)
  ) {
    throw new NotFoundException(API_ERROR.NOT_FOUND);
  }

  return auth.schoolId;
}

/**
 * Turns a resolved scope into a Prisma where fragment.
 * For example, spreading scope "school-a" into a class-section where gives
 * { schoolId: "school-a", ... }, so Prisma filters rows in the database; undefined gives {},
 * allowing platform-wide results. Use the same scoped where for counts when needed.
 * Call resolveSchoolScope first: school staff must never pass an arbitrary or missing scope here.
 */
export function schoolFilter(scope: string | undefined): { schoolId: string } | {} {
  return scope === undefined ? {} : { schoolId: scope };
}

/**
 * Scope for student-only reads: the student's own ID and school.
 * @throws ForbiddenException for any other user type, before any record lookup.
 * @throws NotFoundException when the student has no school (the users_school_scope check forbids it).
 */
export function resolveStudentScope(auth: AuthContext): { studentId: string; schoolId: string } {
  if (auth.userType !== UserType.STUDENT) {
    throw new ForbiddenException(API_ERROR.FORBIDDEN);
  }
  const schoolId = resolveSchoolScope(auth);
  // Fail closed: an undefined scope would drop the school filter entirely.
  if (schoolId === undefined) {
    throw new NotFoundException(API_ERROR.NOT_FOUND);
  }
  return { studentId: auth.userId, schoolId };
}
