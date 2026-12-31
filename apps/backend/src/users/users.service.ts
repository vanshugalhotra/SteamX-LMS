/** Applies user-management rules across tenancy, schools, class sections, and persistence. */
import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { UserType, type Prisma } from '../generated/prisma/client.js';
import { PasswordService } from '../auth/services/password.service.js';
import { USER_ROLE_KEY, type UserRoleKey } from '../auth/permissions.js';
import { auditChanges, type AuditSnapshot } from '../audit/audit-changes.js';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import { resolveSchoolScope, schoolFilter } from '../access/school-scope.js';
import { paginate } from '../common/pagination/paginate.js';
import { searchAny } from '../common/query/text-search.js';
import type { PaginationResponseDto } from '../common/pagination/pagination-response.dto.js';
import { ClassSectionsService } from '../class-sections/class-sections.service.js';
import { SchoolsService } from '../schools/schools.service.js';
import { API_ERROR } from '../common/errors/api-errors.js';
import {
  isEmailUniqueViolation,
  isForeignKeyViolation,
  isPrimaryKeyConflict,
  isSteamxIdUniqueViolation,
  throwConflictOnDuplicate,
  throwNotFoundOnMissing,
} from '../common/errors/prisma-error.js';
import {
  isValidSteamxId as isValidAdminSteamxId,
  normalizeSteamxId,
} from '../common/validators/steamx-id.js';
import type { CreateStudentDto } from './dto/create-student.dto.js';
import type { CreateTeacherDto } from './dto/create-teacher.dto.js';
import type { CreateAdminDto } from './dto/create-admin.dto.js';
import type { UserListQueryDto } from './dto/user-list-query.dto.js';
import type { UserListItemResponseDto } from './dto/user-list-item-response.dto.js';
import type { UserResponseDto } from './dto/user-response.dto.js';
import type { RenameSteamxIdDto } from './dto/rename-steamx-id.dto.js';
import type { UpdateUserDto } from './dto/update-user.dto.js';
import type { UpdateUserStatusDto } from './dto/update-user-status.dto.js';
import { userManageVisibility, userVisibility } from '../access/user-visibility.js';
import { toUserListItem, toUserResponse } from './users.mapper.js';
import { UsersRepository } from './users.repository.js';
import type { UserDetailRecord } from './users.types.js';
import { SteamxIdService } from './steamx-id/steamx-id.service.js';
import { isValidSteamxId as isValidSchoolSteamxId } from './steamx-id/steamx-id.js';
import { assertPlatformStaff } from '../auth/assert-platform-staff.js';

/** The account fields kept in the audit log. Never the password hash. */
function userSnapshot(user: UserDetailRecord): AuditSnapshot {
  const section = user.studentProfile?.classSection;
  return {
    name: user.name,
    steamxId: user.steamxId,
    email: user.email,
    status: user.status,
    role: user.role.key,
    class: section ? `${section.className} - ${section.sectionName}` : null,
    guardianName: user.studentProfile?.guardianName ?? null,
    primaryAssignment: user.teacherProfile?.primaryAssignment ?? null,
  };
}

/** Orchestrates user lifecycle rules across auth, tenancy, school, and profile modules. */
@Injectable()
export class UsersService {
  constructor(
    private readonly users: UsersRepository,
    private readonly passwords: PasswordService,
    private readonly steamxIds: SteamxIdService,
    private readonly sections: ClassSectionsService,
    private readonly schools: SchoolsService,
    private readonly audit: AuditService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(UsersService.name);
  }

  // ─────────────────────────────────────────
  // POST /users/teachers — Create a teacher
  // ─────────────────────────────────────────

  /**
   * Creates a teacher and profile for the active school resolved from the actor and request.
   * @param actor Authenticated actor used to resolve the school scope.
   * @param body Teacher account and profile fields.
   * @returns The created public user response.
   * @throws BadRequestException when the password violates policy.
   * @throws NotFoundException when the requested school is unavailable to the actor.
   * @throws ConflictException when the school is inactive or SteamX ID allocation is exhausted.
   * @throws InternalServerErrorException when the teacher role seed is invalid.
   */
  async createTeacher(actor: AuthContext, body: CreateTeacherDto): Promise<UserResponseDto> {
    const school = await this.schools.resolveActiveSchool(actor, body.schoolId);
    const role = await this.resolveRole(USER_ROLE_KEY.TEACHER, UserType.SCHOOL_STAFF);

    try {
      return await this.steamxIds.withUniqueSteamxId(
        { schoolCode: school.code, name: body.name },
        async (steamxId) => {
          const passwordHash = await this.passwords.hashNewPassword(body.password, steamxId);
          const user = await this.users.createTeacher({
            id: body.id,
            steamxId,
            name: body.name,
            email: body.email ?? null,
            passwordHash,
            schoolId: school.id,
            roleId: role.id,
            userType: UserType.SCHOOL_STAFF,
            primaryAssignment: body.primaryAssignment ?? null,
          });
          this.logger.info(
            { actorId: actor.userId, userId: user.id, schoolId: school.id },
            'Teacher user created',
          );
          await this.audit.record(actor, {
            action: 'user.created',
            target: { id: user.id, name: user.name },
            schoolId: user.schoolId,
            changes: auditChanges(null, userSnapshot(user)),
          });
          return toUserResponse(user);
        },
      );
    } catch (error) {
      if (isPrimaryKeyConflict(error)) {
        throw new ConflictException(API_ERROR.DUPLICATE_REQUEST);
      }
      if (isEmailUniqueViolation(error)) {
        throw new ConflictException(API_ERROR.EMAIL_TAKEN);
      }
      throw error;
    }
  }

  /** Creates a platform admin without a school or profile row. */
  async createAdmin(_actor: AuthContext, body: CreateAdminDto): Promise<UserResponseDto> {
    const steamxId = normalizeSteamxId(body.steamxId);
    if (!isValidAdminSteamxId(steamxId)) {
      throw new BadRequestException(API_ERROR.INVALID_STEAMX_ID);
    }

    const role = await this.resolveRole(USER_ROLE_KEY.ADMIN, UserType.PLATFORM_STAFF);
    const passwordHash = await this.passwords.hashNewPassword(body.password, steamxId);

    try {
      const user = await this.users.createAdmin({
        id: body.id,
        steamxId,
        name: body.name,
        email: body.email ?? null,
        passwordHash,
        roleId: role.id,
      });
      this.logger.info({ actorId: _actor.userId, userId: user.id }, 'Platform admin created');
      await this.audit.record(_actor, {
        action: 'user.created',
        target: { id: user.id, name: user.name },
        schoolId: user.schoolId,
        changes: auditChanges(null, userSnapshot(user)),
      });
      return toUserResponse(user);
    } catch (error) {
      if (isPrimaryKeyConflict(error)) {
        throw new ConflictException(API_ERROR.DUPLICATE_REQUEST);
      }
      if (isSteamxIdUniqueViolation(error)) {
        throw new ConflictException(API_ERROR.STEAMX_ID_TAKEN);
      }
      if (isEmailUniqueViolation(error)) {
        throw new ConflictException(API_ERROR.EMAIL_TAKEN);
      }
      throwConflictOnDuplicate(error, API_ERROR.CONFLICT);
      throw error;
    }
  }

  // ─────────────────────────────────────────
  // POST /users/students — Create a student
  // ─────────────────────────────────────────

  /**
   * Creates a student after checking that the class section belongs to the resolved school.
   * @param actor Authenticated actor used to resolve the school scope.
   * @param body Student account and profile fields.
   * @returns The created public user response.
   * @throws BadRequestException when the password violates policy.
   * @throws NotFoundException when the school or class section is unavailable in scope.
   * @throws ConflictException when the school is inactive or SteamX ID allocation is exhausted.
   * @throws InternalServerErrorException when the student role seed is invalid.
   */
  async createStudent(actor: AuthContext, body: CreateStudentDto): Promise<UserResponseDto> {
    const school = await this.schools.resolveActiveSchool(actor, body.schoolId);
    await this.sections.assertInSchool(body.classSectionId, school.id);
    const role = await this.resolveRole(USER_ROLE_KEY.STUDENT, UserType.STUDENT);

    try {
      return await this.steamxIds.withUniqueSteamxId(
        { schoolCode: school.code, name: body.name },
        async (steamxId) => {
          const passwordHash = await this.passwords.hashNewPassword(body.password, steamxId);
          const user = await this.users.createStudent({
            id: body.id,
            steamxId,
            name: body.name,
            passwordHash,
            schoolId: school.id,
            roleId: role.id,
            userType: UserType.STUDENT,
            classSectionId: body.classSectionId,
            guardianName: body.guardianName ?? null,
          });
          this.logger.info(
            { actorId: actor.userId, userId: user.id, schoolId: school.id },
            'Student user created',
          );
          await this.audit.record(actor, {
            action: 'user.created',
            target: { id: user.id, name: user.name },
            schoolId: user.schoolId,
            changes: auditChanges(null, userSnapshot(user)),
          });
          return toUserResponse(user);
        },
      );
    } catch (error) {
      if (isPrimaryKeyConflict(error)) {
        throw new ConflictException(API_ERROR.DUPLICATE_REQUEST);
      }
      throw error;
    }
  }

  // ─────────────────────────────────────────
  // GET /users — List users
  // ─────────────────────────────────────────

  /**
   * Lists users after applying school scope and caller visibility in the repository predicate.
   * Platform staff see all users, teachers themselves and their managed students, students only themselves.
   * @param actor Authenticated actor defining school and record visibility.
   * @param query Filters and page settings.
   * @returns The matching paginated user list.
   * @throws NotFoundException when an explicitly requested school is outside the actor's scope.
   */
  async findMany(
    actor: AuthContext,
    query: UserListQueryDto,
  ): Promise<PaginationResponseDto<UserListItemResponseDto>> {
    const scope = resolveSchoolScope(actor, query.schoolId);
    // AND keeps the visibility rule and the search OR from overwriting each other.
    const where: Prisma.UserWhereInput = {
      AND: [
        schoolFilter(scope),
        userVisibility(actor),
        query.role === undefined ? {} : { role: { is: { key: query.role } } },
        query.status === undefined ? {} : { status: query.status },
        query.classSectionId === undefined
          ? {}
          : { studentProfile: { is: { classSectionId: query.classSectionId } } },
        searchAny(['name', 'steamxId', 'email'], query.q),
      ],
    };
    const { items, total } = await this.users.findMany(where, query);
    return paginate(items.map(toUserListItem), query.page, query.limit, total);
  }

  // ─────────────────────────────────────────
  // GET /users/:id — Get a user
  // ─────────────────────────────────────────

  /**
   * Loads one user using combined school-scope and caller-visibility predicates.
   * @param actor Authenticated actor defining school and record visibility.
   * @param id User UUID.
   * @returns The visible user's public response.
   * @throws NotFoundException when the user is missing, outside school scope, or invisible.
   */
  async findById(actor: AuthContext, id: string): Promise<UserResponseDto> {
    const scope = resolveSchoolScope(actor);
    const user = await this.users.findById({
      ...schoolFilter(scope),
      // Keep ID and visibility predicates together in the lookup instead of checking ownership after fetch.
      AND: [{ id }, userVisibility(actor)],
    });
    if (!user) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    return toUserResponse(user);
  }

  /**
   * Validates and renames a visible school user's SteamX ID under the existing school scope.
   * The repository enables the database guard only inside the rename transaction.
   * @param actor Authenticated actor defining school and record visibility.
   * @param id User UUID.
   * @param body Requested SteamX ID.
   * @returns The renamed user's public response, or the unchanged response for a no-op.
   * @throws BadRequestException when the user is not a school user or the ID fails validation.
   * @throws NotFoundException when the user is missing or invisible.
   * @throws ConflictException when the SteamX ID is already in use.
   */
  async renameSteamxId(
    actor: AuthContext,
    id: string,
    body: RenameSteamxIdDto,
  ): Promise<UserResponseDto> {
    const { user, where } = await this.findVisibleTarget(actor, id);
    let steamxId: string;
    if (user.userType === UserType.PLATFORM_STAFF) {
      steamxId = normalizeSteamxId(body.steamxId);
      if (!isValidAdminSteamxId(steamxId)) {
        throw new BadRequestException(API_ERROR.INVALID_STEAMX_ID);
      }
    } else {
      if (user.schoolId === null) {
        throw new BadRequestException(API_ERROR.USER_NOT_MANAGEABLE);
      }
      const school = await this.schools.findCodeById(user.schoolId);
      steamxId = normalizeSteamxId(body.steamxId);
      if (!school || !isValidSchoolSteamxId(steamxId, school.code)) {
        throw new BadRequestException(API_ERROR.INVALID_STEAMX_ID);
      }
    }
    if (steamxId === user.steamxId) {
      return toUserResponse(user);
    }

    try {
      const renamed = await this.users.renameSteamxId(where, steamxId);
      if (!renamed) {
        throw new NotFoundException(API_ERROR.NOT_FOUND);
      }
      this.logger.info(
        {
          actorId: actor.userId,
          userId: renamed.id,
        },
        'User SteamX ID renamed',
      );
      await this.audit.record(actor, {
        action: 'user.steamx_id_changed',
        target: { id: renamed.id, name: renamed.name },
        schoolId: renamed.schoolId,
        changes: auditChanges(userSnapshot(user), userSnapshot(renamed)),
      });
      return toUserResponse(renamed);
    } catch (error) {
      throwConflictOnDuplicate(error, API_ERROR.STEAMX_ID_TAKEN);
      throw error;
    }
  }

  /**
   * Updates applicable account and profile fields together for a visible school user.
   * Changing a student's current class does not change delivery enrollments.
   * @param actor Authenticated actor defining school and record visibility.
   * @param id User UUID.
   * @param body Account and profile changes.
   * @returns The updated user's public response.
   * @throws BadRequestException for empty, inapplicable, or unmanageable changes.
   * @throws NotFoundException when the user or requested class section is unavailable in scope.
   * @throws ConflictException when an account field conflicts with another user.
   */
  async update(actor: AuthContext, id: string, body: UpdateUserDto): Promise<UserResponseDto> {
    const { user, where } = await this.findVisibleTarget(actor, id);

    if (Object.values(body).every((value) => value === undefined)) {
      throw new BadRequestException(API_ERROR.EMPTY_UPDATE);
    }

    if (
      (user.userType === UserType.PLATFORM_STAFF &&
        (body.primaryAssignment !== undefined ||
          body.guardianName !== undefined ||
          body.classSectionId !== undefined)) ||
      (user.userType === UserType.STUDENT &&
        (body.email !== undefined || body.primaryAssignment !== undefined)) ||
      (user.userType === UserType.SCHOOL_STAFF &&
        (body.guardianName !== undefined || body.classSectionId !== undefined))
    ) {
      throw new BadRequestException(API_ERROR.FIELD_NOT_APPLICABLE);
    }

    const userData: Prisma.UserUpdateManyMutationInput = {
      ...(body.name === undefined ? {} : { name: body.name }),
      ...(body.email === undefined ? {} : { email: body.email }),
    };

    let profileData:
      | { teacher: Prisma.TeacherProfileUncheckedUpdateManyInput }
      | { student: Prisma.StudentProfileUncheckedUpdateManyInput }
      | undefined;
    if (user.userType === UserType.SCHOOL_STAFF && body.primaryAssignment !== undefined) {
      profileData = { teacher: { primaryAssignment: body.primaryAssignment } };
    }
    if (user.userType === UserType.STUDENT) {
      const studentData: Prisma.StudentProfileUncheckedUpdateManyInput = {};
      if (body.guardianName !== undefined) {
        studentData.guardianName = body.guardianName;
      }
      if (
        body.classSectionId !== undefined &&
        body.classSectionId !== user.studentProfile?.classSectionId
      ) {
        if (user.schoolId === null) {
          throw new NotFoundException(API_ERROR.NOT_FOUND);
        }
        await this.sections.assertInSchool(body.classSectionId, user.schoolId);
        studentData.classSectionId = body.classSectionId;
      }
      if (Object.keys(studentData).length > 0) {
        profileData = { student: studentData };
      }
    }

    if (Object.keys(userData).length === 0 && profileData === undefined) {
      return toUserResponse(user);
    }

    try {
      const updated = await this.users.update(id, where, userData, user.schoolId, profileData);
      if (!updated) {
        throw new NotFoundException(API_ERROR.NOT_FOUND);
      }
      this.logger.info(
        {
          actorId: actor.userId,
          userId: updated.id,
          schoolId: updated.schoolId,
        },
        'User updated',
      );
      await this.audit.record(actor, {
        action: 'user.updated',
        target: { id: updated.id, name: updated.name },
        schoolId: updated.schoolId,
        changes: auditChanges(userSnapshot(user), userSnapshot(updated)),
      });
      return toUserResponse(updated);
    } catch (error) {
      if (isEmailUniqueViolation(error)) {
        throw new ConflictException(API_ERROR.EMAIL_TAKEN);
      }
      throwConflictOnDuplicate(error, API_ERROR.CONFLICT);
      throw error;
    }
  }

  /**
   * Changes a visible user's status; rejects self-changes.
   * @param actor Authenticated actor defining school and record visibility.
   * @param id User UUID.
   * @param body Target status.
   * @returns The updated user's public response.
   * @throws BadRequestException when the actor targets themself.
   * @throws NotFoundException when the user is missing or invisible.
   * @throws ConflictException when deactivation would leave no active admin.
   */
  async updateStatus(
    actor: AuthContext,
    id: string,
    body: UpdateUserStatusDto,
  ): Promise<UserResponseDto> {
    const { user, where } = await this.findVisibleTarget(actor, id);
    if (user.id === actor.userId) {
      throw new BadRequestException(API_ERROR.CANNOT_DEACTIVATE_SELF);
    }
    if (user.status === body.status) {
      return toUserResponse(user);
    }

    const updated = await this.users.updateStatus(user.id, where, body.status);
    if (!updated) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    this.logger.info(
      {
        actorId: actor.userId,
        userId: updated.id,
        oldStatus: user.status,
        newStatus: updated.status,
      },
      'User status changed',
    );
    await this.audit.record(actor, {
      action: 'user.status_changed',
      target: { id: updated.id, name: updated.name },
      schoolId: updated.schoolId,
      changes: auditChanges(userSnapshot(user), userSnapshot(updated)),
    });
    return toUserResponse(updated);
  }

  /**
   * Resets another visible user's password and requires a change at next login.
   * @param actor Authenticated actor defining school and record visibility.
   * @param userId Target user UUID.
   * @param newPassword Replacement password in plaintext, validated before hashing.
   * @throws BadRequestException for a self-reset or a password-policy violation.
   * @throws NotFoundException when the target user is missing or invisible.
   */
  async resetPassword(actor: AuthContext, userId: string, newPassword: string): Promise<void> {
    const { user, where } = await this.findVisibleTarget(actor, userId);
    if (user.id === actor.userId) {
      throw new BadRequestException(API_ERROR.CANNOT_RESET_OWN_PASSWORD);
    }
    const passwordHash = await this.passwords.hashNewPassword(newPassword, user.steamxId);
    const updated = await this.users.resetPassword(where, passwordHash);
    if (!updated) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    this.logger.info({ actorId: actor.userId, targetId: user.id }, 'Password reset');
    await this.audit.record(actor, {
      action: 'user.password_reset',
      target: { id: user.id, name: user.name },
      schoolId: user.schoolId,
    });
  }

  // ─────────────────────────────────────────
  // DELETE /users/:id — Delete a user with no history
  // ─────────────────────────────────────────
  /**
   * Deletes a teacher, student, or admin account with no history after admin-only access checks.
   * Profile deletion is followed by user deletion in one transaction.
   * @param actor Authenticated platform-staff actor.
   * @param id User UUID.
   * @throws BadRequestException for self-delete.
   * @throws ConflictException for last-active-admin or FK history.
   * @throws NotFoundException when the user is missing or outside scope.
   */
  async delete(actor: AuthContext, id: string): Promise<void> {
    assertPlatformStaff(actor);
    const { user } = await this.findVisibleTarget(actor, id);
    if (user.id === actor.userId) {
      throw new BadRequestException(API_ERROR.CANNOT_DELETE_SELF);
    }

    try {
      const deleted = await this.users.delete(id);
      if (!deleted) {
        throw new NotFoundException(API_ERROR.NOT_FOUND);
      }
      this.logger.info(
        {
          actorId: actor.userId,
          deletedUserId: user.id,
          timestamp: new Date().toISOString(),
        },
        'User deleted',
      );
      await this.audit.record(actor, {
        action: 'user.deleted',
        target: { id: user.id, name: user.name },
        schoolId: user.schoolId,
        changes: auditChanges(userSnapshot(user), null),
      });
    } catch (error) {
      if (isForeignKeyViolation(error)) {
        throw new ConflictException({
          ...API_ERROR.USER_HAS_HISTORY,
          details: { blockers: ['history'] },
        });
      }
      throwNotFoundOnMissing(error);
      throw error;
    }
  }

  /**
   * Loads a mutation target using combined ID, school-scope, and manage-visibility predicates.
   * This returns the same not-found error for missing, foreign, and invisible users.
   * @param actor Authenticated actor defining school and record visibility.
   * @param id Target user UUID.
   * @returns The visible user and predicate reused by the mutation.
   * @throws ForbiddenException when the actor may not manage users (students).
   * @throws NotFoundException when the user is missing, foreign, or invisible.
   */
  private async findVisibleTarget(
    actor: AuthContext,
    id: string,
  ): Promise<{ user: UserDetailRecord; where: Prisma.UserWhereInput }> {
    // Visibility first: a wrong role is 403 before school scope can answer 404.
    const visibility = userManageVisibility(actor);
    const scope = resolveSchoolScope(actor);
    const where: Prisma.UserWhereInput = {
      AND: [{ id }, schoolFilter(scope), visibility],
    };
    const user = await this.users.findById(where);
    if (!user) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    return { user, where };
  }

  /**
   * Treats missing or mismatched role seed data as a server configuration error.
   * @param roleKey Role key required for the account.
   * @param userType Expected account type for the role.
   * @returns The matching role ID.
   * @throws InternalServerErrorException when role configuration is missing or inconsistent.
   */
  private async resolveRole(roleKey: UserRoleKey, userType: UserType): Promise<{ id: number }> {
    const role = await this.users.findRole(roleKey);
    if (!role || role.userType !== userType) {
      throw new InternalServerErrorException(API_ERROR.ROLE_CONFIGURATION_ERROR);
    }
    return { id: role.id };
  }
}
