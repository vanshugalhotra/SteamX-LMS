import { describe, expect, it } from 'vitest';
import { UserType } from '../generated/prisma/client.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import { userVisibility } from './user-visibility.js';

// Teacher and admin visibility are proven against the database (access-scope-rules.db-spec) and
// over HTTP (users-read e2e); only the fail-closed student rule is pure logic worth pinning here.
describe('userVisibility', () => {
  it('limits a student to their own account', () => {
    const student: AuthContext = {
      userId: 'user-1',
      steamxId: 'SCHOOLUSER1',
      name: 'User',
      roleKey: 'student',
      userType: UserType.STUDENT,
      schoolId: 'school-1',
      mustChangePassword: false,
    };

    expect(userVisibility(student)).toEqual({ id: 'user-1' });
  });
});
