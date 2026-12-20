/**
 * Runs Prisma queries for users and creates each account with its profile atomically.
 */
import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma, UserStatus, UserType } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { paginatedSearch } from '../common/repositories/paginated-search.js';
import { toOrderBy, type SortOption } from '../common/query/sort.js';
import { USER_DETAIL_SELECT, USER_LIST_SELECT } from './users.types.js';
import type { UserDetailRecord, UserListRecord } from './users.types.js';
import type { UserListQueryDto, UserSortKey } from './dto/user-list-query.dto.js';
import { API_ERROR } from '../common/errors/api-errors.js';
import { activeUserSql } from '../entitlement/status-rules.js';
import { USER_ROLE_KEY } from '../auth/permissions.js';

const USER_SORTS: Record<UserSortKey, SortOption<Prisma.UserOrderByWithRelationInput>> = {
  name: { defaultOrder: 'asc', orderBy: (order) => ({ name: order }) },
  steamxId: { defaultOrder: 'asc', orderBy: (order) => ({ steamxId: order }) },
  created: { defaultOrder: 'desc', orderBy: (order) => ({ createdAt: order }) },
};

export type { UserDetailRecord, UserListRecord } from './users.types.js';

/** Runs user persistence queries; related profile writes stay in the same transaction. */
@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Loads a role and its account type by key. */
  findRole(key: string) {
    return this.prisma.role.findUnique({
      where: { key },
      select: { id: true, userType: true },
    });
  }

  /** Creates a platform-admin user in a single insert; admins have no profile row. */
  async createAdmin(input: {
    id?: string;
    steamxId: string;
    name: string;
    email: string | null;
    passwordHash: string;
    roleId: number;
  }): Promise<UserDetailRecord> {
    const user = await this.prisma.user.create({
      data: {
        ...(input.id === undefined ? {} : { id: input.id }),
        steamxId: input.steamxId,
        name: input.name,
        email: input.email,
        passwordHash: input.passwordHash,
        schoolId: null,
        roleId: input.roleId,
        userType: UserType.PLATFORM_STAFF,
        mustChangePassword: true,
      },
      select: { id: true },
    });
    return this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: USER_DETAIL_SELECT,
    });
  }

  /**
   * Creates a user and teacher profile in one transaction.
   * @param input Account credentials, school, role, and teacher profile fields.
   * @returns The created user with its selected profile details.
   */
  async createTeacher(input: {
    id?: string;
    steamxId: string;
    name: string;
    email: string | null;
    passwordHash: string;
    schoolId: string;
    roleId: number;
    userType: UserType;
    primaryAssignment: string | null;
  }): Promise<UserDetailRecord> {
    // The database requires the account and its teacher profile to exist together.
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          ...(input.id === undefined ? {} : { id: input.id }),
          steamxId: input.steamxId,
          name: input.name,
          email: input.email,
          passwordHash: input.passwordHash,
          schoolId: input.schoolId,
          roleId: input.roleId,
          userType: input.userType,
          mustChangePassword: true,
        },
        select: { id: true },
      });
      await tx.teacherProfile.create({
        data: {
          userId: user.id,
          schoolId: input.schoolId,
          primaryAssignment: input.primaryAssignment,
        },
      });
      return tx.user.findUniqueOrThrow({
        where: { id: user.id },
        select: USER_DETAIL_SELECT,
      });
    });
  }

  /**
   * Creates a user and student profile in one transaction.
   * @param input Account credentials, school, role, class, and student profile fields.
   * @returns The created user with its selected profile details.
   */
  async createStudent(input: {
    id?: string;
    steamxId: string;
    name: string;
    passwordHash: string;
    schoolId: string;
    roleId: number;
    userType: UserType;
    classSectionId: string;
    guardianName: string | null;
  }): Promise<UserDetailRecord> {
    // The database requires the account and its student profile to exist together.
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          ...(input.id === undefined ? {} : { id: input.id }),
          steamxId: input.steamxId,
          name: input.name,
          passwordHash: input.passwordHash,
          schoolId: input.schoolId,
          roleId: input.roleId,
          userType: input.userType,
          mustChangePassword: true,
        },
        select: { id: true },
      });
      await tx.studentProfile.create({
        data: {
          userId: user.id,
          schoolId: input.schoolId,
          classSectionId: input.classSectionId,
          guardianName: input.guardianName,
        },
      });
      return tx.user.findUniqueOrThrow({
        where: { id: user.id },
        select: USER_DETAIL_SELECT,
      });
    });
  }

  /**
   * Lists matching users in the requested order.
   * @param where Caller-provided scope and visibility predicates.
   * @param query Requested page, limit and sort.
   * @returns The matching page and total count.
   */
  async findMany(
    where: Prisma.UserWhereInput,
    query: Pick<UserListQueryDto, 'page' | 'limit' | 'sort' | 'order'>,
  ): Promise<{ items: UserListRecord[]; total: number }> {
    return paginatedSearch({
      where,
      orderBy: toOrderBy(USER_SORTS, query.sort, query.order),
      page: query.page,
      limit: query.limit,
      findMany: (args) =>
        this.prisma.user.findMany({
          ...args,
          select: USER_LIST_SELECT,
        }),
      count: (filter) => this.prisma.user.count({ where: filter }),
    });
  }

  /** Loads one user matching the supplied scope and visibility predicates. */
  findById(where: Prisma.UserWhereInput): Promise<UserDetailRecord | null> {
    return this.prisma.user.findFirst({
      where,
      select: USER_DETAIL_SELECT,
    });
  }

  /**
   * Renames a matching user's SteamX ID with the database guard enabled only in this transaction.
   * @param where Caller-provided scope and visibility predicates.
   * @param steamxId New SteamX ID.
   * @returns The updated user, or null when no matching user exists.
   */
  renameSteamxId(where: Prisma.UserWhereInput, steamxId: string): Promise<UserDetailRecord | null> {
    return this.prisma.$transaction(async (tx) => {
      // A database trigger blocks steamx_id changes unless steamx.allow_steamx_id_change is on.
      // Transaction-local configuration keeps that exception limited to this rename.
      await tx.$queryRaw`SELECT set_config('steamx.allow_steamx_id_change', 'on', true)`;
      const result = await tx.user.updateMany({
        where,
        data: { steamxId },
      });
      if (result.count === 0) {
        return null;
      }
      return tx.user.findFirst({ where, select: USER_DETAIL_SELECT });
    });
  }

  /**
   * Updates account and profile fields atomically without changing delivery enrollments.
   * @param userId User whose profile and enrollments may change.
   * @param where Caller-provided user scope and visibility predicates.
   * @param userData Account fields to update.
   * @param schoolId School that owns the user and related records.
   * @param profileData Optional teacher or student profile changes.
   * @returns The updated user or null.
   */
  update(
    userId: string,
    where: Prisma.UserWhereInput,
    userData: Prisma.UserUpdateManyMutationInput,
    schoolId: string | null,
    profileData?:
      | { teacher: Prisma.TeacherProfileUncheckedUpdateManyInput }
      | { student: Prisma.StudentProfileUncheckedUpdateManyInput },
  ): Promise<UserDetailRecord | null> {
    // User and profile fields must commit together so a partial update is never reported as success.
    return this.prisma.$transaction(async (tx) => {
      const visible = await tx.user.findFirst({ where, select: { id: true } });
      if (!visible) {
        return null;
      }

      if (Object.keys(userData).length > 0) {
        const user = await tx.user.updateMany({ where, data: userData });
        if (user.count === 0) {
          return null;
        }
      }

      if (profileData) {
        if (schoolId === null) {
          throw new Error('School profile update requires a school ID');
        }
        if ('teacher' in profileData) {
          const result = await tx.teacherProfile.updateMany({
            where: { userId, schoolId },
            data: profileData.teacher,
          });
          if (result.count === 0) {
            throw new Error('Expected teacher profile update to affect one row');
          }
        } else {
          const result = await tx.studentProfile.updateMany({
            where: { userId, schoolId },
            data: profileData.student,
          });
          if (result.count === 0) {
            throw new Error('Expected student profile update to affect one row');
          }
        }
      }

      return tx.user.findFirst({ where, select: USER_DETAIL_SELECT });
    });
  }

  /**
   * Changes a matching user's status and reloads the updated record.
   * Deactivation locks the active admin rows first, so two concurrent deactivations cannot
   * leave the platform without an active admin.
   * @throws ConflictException LAST_ADMIN_CANNOT_BE_DEACTIVATED when the target is the only active admin.
   */
  updateStatus(
    userId: string,
    where: Prisma.UserWhereInput,
    status: UserStatus,
  ): Promise<UserDetailRecord | null> {
    return this.prisma.$transaction(async (tx) => {
      if (status === UserStatus.INACTIVE) {
        const activeAdminIds = await this.lockActiveAdminIds(tx);
        if (activeAdminIds.includes(userId) && activeAdminIds.length <= 1) {
          throw new ConflictException(API_ERROR.LAST_ADMIN_CANNOT_BE_DEACTIVATED);
        }
      }
      const result = await tx.user.updateMany({ where, data: { status } });
      return result.count === 0 ? null : tx.user.findFirst({ where, select: USER_DETAIL_SELECT });
    });
  }

  /**
   * Locks active admin rows in id order and returns their ids. The fixed order makes concurrent
   * callers queue instead of deadlocking, and a waiting caller re-reads the committed status.
   */
  private async lockActiveAdminIds(tx: Prisma.TransactionClient): Promise<string[]> {
    const rows = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      SELECT u."id"
      FROM "users" u
      JOIN "roles" r ON r."id" = u."role_id"
      WHERE r."key" = ${USER_ROLE_KEY.ADMIN}
        AND u."user_type" = 'PLATFORM_STAFF'
        AND ${activeUserSql('u')}
      ORDER BY u."id"
      FOR UPDATE OF u
    `);
    return rows.map((row) => row.id);
  }

  /**
   * Replaces a matching user's password hash and requires a password change at next login.
   * @param where Caller-provided user scope and visibility predicates.
   * @param passwordHash New password hash.
   * @returns Whether a user record was updated.
   */
  async resetPassword(where: Prisma.UserWhereInput, passwordHash: string): Promise<boolean> {
    const result = await this.prisma.user.updateMany({
      where,
      data: {
        passwordHash,
        mustChangePassword: true,
        passwordChangedAt: new Date(),
      },
    });
    return result.count > 0;
  }

  /**
   * Deletes a user's profile, then account, in one transaction. Callers are platform staff only,
   * so there is no school scope here.
   * FK RESTRICT on history tables is the backstop; no in-app history scan is performed.
   * @throws ConflictException LAST_ADMIN_CANNOT_BE_DELETED when the target is the only active admin.
   */
  delete(id: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const [target] = await tx.$queryRaw<
        Array<{ id: string; userType: UserType; status: UserStatus; roleKey: string }>
      >(Prisma.sql`
        SELECT u."id", u."user_type" AS "userType", u."status", r."key" AS "roleKey"
        FROM "users" u
        JOIN "roles" r ON r."id" = u."role_id"
        WHERE u."id" = ${id}::uuid
        FOR UPDATE OF u
      `);
      if (!target) {
        return false;
      }

      if (
        target.userType === UserType.PLATFORM_STAFF &&
        target.roleKey === USER_ROLE_KEY.ADMIN &&
        target.status === UserStatus.ACTIVE
      ) {
        const activeAdminIds = await this.lockActiveAdminIds(tx);
        if (activeAdminIds.length <= 1) {
          throw new ConflictException(API_ERROR.LAST_ADMIN_CANNOT_BE_DELETED);
        }
      }

      const userType = target.userType;
      if (userType === UserType.STUDENT) {
        await tx.studentProfile.deleteMany({ where: { userId: id } });
      } else if (userType === UserType.SCHOOL_STAFF) {
        await tx.teacherProfile.deleteMany({ where: { userId: id } });
      }
      await tx.user.delete({ where: { id }, select: { id: true } });
      return true;
    });
  }
}
