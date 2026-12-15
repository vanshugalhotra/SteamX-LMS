/**
 * Status rules shared across features, as raw SQL fragments and one Prisma value list. Every value comes from the
 * generated enums and is sent as a bind with an explicit cast, so a renamed enum value breaks compilation instead of
 * leaving stale SQL. Single-feature statuses stay at their call site; see docs/entitlements.md "Shared status rules".
 */
import {
  ContentStatus,
  DeliveryStatus,
  EnrollmentStatus,
  Prisma,
  SchoolStatus,
  UserStatus,
} from '../generated/prisma/client.js';
import { sqlAlias } from './subscription-term.js';

/** Content the learning views may serve. Students additionally need audience STUDENT and a release. */
export const SERVABLE_CONTENT_STATUSES = [ContentStatus.ACTIVE, ContentStatus.ARCHIVED] as const;

/** `alias.status` is a servable content status (lessons, modules, courses). */
export function servableContentSql(alias: string): Prisma.Sql {
  const values = Prisma.join(
    SERVABLE_CONTENT_STATUSES.map((status) => Prisma.sql`${status}::content_status`),
    ', ',
  );
  return Prisma.sql`${sqlAlias(alias)}.status IN (${values})`;
}

/** The delivery_enrollments row at `alias` is ACTIVE. */
export function activeEnrollmentSql(alias: string): Prisma.Sql {
  return Prisma.sql`${sqlAlias(alias)}.status = ${EnrollmentStatus.ACTIVE}::enrollment_status`;
}

/** The deliveries row at `alias` is ACTIVE; the SQL side of deliveryStatusBlocker. */
export function activeDeliverySql(alias: string): Prisma.Sql {
  return Prisma.sql`${sqlAlias(alias)}.status = ${DeliveryStatus.ACTIVE}::delivery_status`;
}

/** The schools row at `alias` is ACTIVE; the SQL side of schoolBlocker. */
export function activeSchoolSql(alias: string): Prisma.Sql {
  return Prisma.sql`${sqlAlias(alias)}.status = ${SchoolStatus.ACTIVE}::school_status`;
}

/** The users row at `alias` is ACTIVE; the SQL side of the user part of accountBlocker and assigneeBlocker. */
export function activeUserSql(alias: string): Prisma.Sql {
  return Prisma.sql`${sqlAlias(alias)}.status = ${UserStatus.ACTIVE}::user_status`;
}
