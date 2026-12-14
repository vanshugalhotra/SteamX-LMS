/** Trusted request identity populated by AuthGuard and consumed by services and decorators. */
import type { UserType } from '../../generated/prisma/client.js';

/** Authenticated identity and authorization attributes attached to each HTTP request. */
export type AuthContext = {
  userId: string;
  steamxId: string;
  name: string;
  roleKey: string;
  userType: UserType;
  schoolId: string | null;
  mustChangePassword: boolean;
};

/** The account fields both login and AuthGuard load, shaped by AuthContextRepository. */
type AuthUserRecord = {
  id: string;
  steamxId: string;
  name: string;
  userType: UserType;
  schoolId: string | null;
  mustChangePassword: boolean;
  role: { key: string };
};

/** Single mapping from a loaded account to the request identity, so login and /me cannot drift. */
export function toAuthContext(user: AuthUserRecord): AuthContext {
  return {
    userId: user.id,
    steamxId: user.steamxId,
    name: user.name,
    roleKey: user.role.key,
    userType: user.userType,
    schoolId: user.schoolId,
    mustChangePassword: user.mustChangePassword,
  };
}
