import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentAuth } from '../auth/decorators/current-auth.decorator.js';
import { RequirePermission } from '../auth/decorators/require-permission.decorator.js';
import { PERMISSION } from '../auth/permissions.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import { ApiProtectedController } from '../common/decorators/api-protected-controller.decorator.js';
import { CreateStudentDto } from './dto/create-student.dto.js';
import { CreateTeacherDto } from './dto/create-teacher.dto.js';
import { CreateAdminDto } from './dto/create-admin.dto.js';
import { UserListQueryDto } from './dto/user-list-query.dto.js';
import { UserListResponseDto } from './dto/user-list-response.dto.js';
import { UserResponseDto } from './dto/user-response.dto.js';
import { UsersService } from './users.service.js';
import { RenameSteamxIdDto } from './dto/rename-steamx-id.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UpdateUserStatusDto } from './dto/update-user-status.dto.js';

/** Declares user-management routes; business rules and visibility checks live in UsersService. */
@ApiTags('Users')
@ApiProtectedController()
@ApiForbiddenResponse({
  description: 'The required permission is missing, or Origin is invalid.',
})
@Controller({ path: 'users' })
export class UsersController {
  constructor(private readonly users: UsersService) {}

  // ─────────────────────────────────────────
  // POST /users/admins — Create a platform admin
  // ─────────────────────────────────────────

  /** Creates a platform admin with no school or profile. */
  @RequirePermission(PERMISSION.USER_MANAGE_ADMIN)
  @Post('admins')
  @ApiOperation({ summary: 'Create a platform admin' })
  @ApiCreatedResponse({ description: 'Admin created.', type: UserResponseDto })
  @ApiBadRequestResponse({ description: 'Admin details or SteamX ID are invalid.' })
  @ApiConflictResponse({
    description: 'DUPLICATE_REQUEST for a repeated id, STEAMX_ID_TAKEN, or EMAIL_TAKEN.',
  })
  createAdmin(
    @CurrentAuth() actor: AuthContext,
    @Body() body: CreateAdminDto,
  ): Promise<UserResponseDto> {
    return this.users.createAdmin(actor, body);
  }

  // ─────────────────────────────────────────
  // DELETE /users/:id — Delete a user with no history
  // ─────────────────────────────────────────
  /** Deletes a manageable user only when profile and history foreign keys allow it. */
  @RequirePermission(PERMISSION.USER_DEACTIVATE)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a user with no history' })
  @ApiNoContentResponse({ description: 'User and any profile deleted.' })
  @ApiBadRequestResponse({ description: 'The user ID is not a UUID, or CANNOT_DELETE_SELF.' })
  @ApiConflictResponse({
    description: 'LAST_ADMIN_CANNOT_BE_DELETED or USER_HAS_HISTORY prevents deletion.',
  })
  @ApiNotFoundResponse({ description: 'User not found or not visible.' })
  delete(@CurrentAuth() actor: AuthContext, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.users.delete(actor, id);
  }

  // ─────────────────────────────────────────
  // POST /users/teachers — Create a teacher
  // ─────────────────────────────────────────

  /** Creates a teacher from the request body and returns its public profile; invalid input or conflicts are rejected. */
  @RequirePermission(PERMISSION.USER_CREATE_TEACHER)
  @Post('teachers')
  @ApiOperation({ summary: 'Create a teacher' })
  @ApiCreatedResponse({ description: 'Teacher created.', type: UserResponseDto })
  @ApiBadRequestResponse({ description: 'Teacher details are invalid.' })
  @ApiConflictResponse({
    description:
      'DUPLICATE_REQUEST for a repeated client id, EMAIL_TAKEN, SCHOOL_INACTIVE, or STEAMX_ID_UNAVAILABLE.',
  })
  @ApiNotFoundResponse({ description: 'School not found.' })
  createTeacher(
    @CurrentAuth() actor: AuthContext,
    @Body() body: CreateTeacherDto,
  ): Promise<UserResponseDto> {
    return this.users.createTeacher(actor, body);
  }

  // ─────────────────────────────────────────
  // POST /users/students — Create a student
  // ─────────────────────────────────────────

  /** Creates a student from the request body and returns its public profile; section ownership is checked. */
  @RequirePermission(PERMISSION.USER_CREATE_STUDENT)
  @Post('students')
  @ApiOperation({ summary: 'Create a student' })
  @ApiCreatedResponse({ description: 'Student created.', type: UserResponseDto })
  @ApiBadRequestResponse({ description: 'Student details are invalid.' })
  @ApiConflictResponse({
    description:
      'DUPLICATE_REQUEST for a repeated client id; otherwise a school, unique user, or SteamX ID conflict.',
  })
  @ApiNotFoundResponse({
    description: 'School or class section not found.',
  })
  createStudent(
    @CurrentAuth() actor: AuthContext,
    @Body() body: CreateStudentDto,
  ): Promise<UserResponseDto> {
    return this.users.createStudent(actor, body);
  }

  // ─────────────────────────────────────────
  // GET /users — List users
  // ─────────────────────────────────────────

  /** Returns a paginated user list filtered by the query, caller visibility, and school scope. */
  @RequirePermission(PERMISSION.USER_READ)
  @Get()
  @ApiOperation({ summary: 'List users' })
  @ApiOkResponse({ description: 'Paginated users.', type: UserListResponseDto })
  @ApiBadRequestResponse({
    description: 'Query parameters are invalid.',
  })
  @ApiNotFoundResponse({
    description: 'School staff requested a school other than their own.',
  })
  findMany(
    @CurrentAuth() actor: AuthContext,
    @Query() query: UserListQueryDto,
  ): Promise<UserListResponseDto> {
    return this.users.findMany(actor, query);
  }

  // ─────────────────────────────────────────
  // GET /users/:id — Get a user
  // ─────────────────────────────────────────

  /** Returns one visible user; foreign and nonexistent IDs share the same NotFoundException. */
  @RequirePermission(PERMISSION.USER_READ)
  @Get(':id')
  @ApiOperation({ summary: 'Get a user' })
  @ApiOkResponse({ description: 'User details.', type: UserResponseDto })
  @ApiBadRequestResponse({ description: 'The user ID is not a UUID.' })
  @ApiNotFoundResponse({ description: 'User not found or not visible.' })
  findById(
    @CurrentAuth() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<UserResponseDto> {
    return this.users.findById(actor, id);
  }

  // ─────────────────────────────────────────
  // PATCH /users/:id — Update a user
  // ─────────────────────────────────────────

  /** Updates supported account/profile fields and returns the profile; invalid fields or IDs are rejected. */
  @RequirePermission(PERMISSION.USER_UPDATE)
  @Patch(':id')
  @ApiOperation({ summary: 'Update a user' })
  @ApiOkResponse({ description: 'User updated.', type: UserResponseDto })
  @ApiBadRequestResponse({ description: 'The update is invalid or a field does not apply.' })
  @ApiConflictResponse({ description: 'EMAIL_TAKEN: the email is already used by another user.' })
  @ApiNotFoundResponse({ description: 'User not found or not visible.' })
  update(
    @CurrentAuth() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateUserDto,
  ): Promise<UserResponseDto> {
    return this.users.update(actor, id, body);
  }

  // ─────────────────────────────────────────
  // PATCH /users/:id/status — Change user status
  // ─────────────────────────────────────────

  /** Changes a visible user's status and returns the profile; self-deactivation is rejected. */
  @RequirePermission(PERMISSION.USER_DEACTIVATE)
  @Patch(':id/status')
  @ApiOperation({ summary: 'Change a user status' })
  @ApiOkResponse({ description: 'User status updated.', type: UserResponseDto })
  @ApiBadRequestResponse({
    description: 'The user ID or status is invalid, or CANNOT_DEACTIVATE_SELF.',
  })
  @ApiConflictResponse({
    description: 'LAST_ADMIN_CANNOT_BE_DEACTIVATED: the target is the only active admin.',
  })
  @ApiNotFoundResponse({ description: 'User not found or not visible.' })
  updateStatus(
    @CurrentAuth() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateUserStatusDto,
  ): Promise<UserResponseDto> {
    return this.users.updateStatus(actor, id, body);
  }

  // ─────────────────────────────────────────
  // PATCH /users/:id/steamx-id — Rename a user's SteamX ID
  // ─────────────────────────────────────────

  /** Renames a visible user's login ID and returns the profile; invalid or duplicate IDs are rejected. */
  @RequirePermission(PERMISSION.USER_STEAMX_ID_UPDATE)
  @Patch(':id/steamx-id')
  @ApiOperation({ summary: "Rename a user's SteamX ID" })
  @ApiOkResponse({ description: "User's SteamX ID updated.", type: UserResponseDto })
  @ApiBadRequestResponse({ description: 'The user ID or SteamX ID is invalid.' })
  @ApiConflictResponse({ description: 'The SteamX ID is already in use.' })
  @ApiNotFoundResponse({ description: 'User not found or not visible.' })
  renameSteamxId(
    @CurrentAuth() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RenameSteamxIdDto,
  ): Promise<UserResponseDto> {
    return this.users.renameSteamxId(actor, id, body);
  }

  // ─────────────────────────────────────────
  // POST /users/:id/reset-password — Reset a user password
  // ─────────────────────────────────────────

  /** Resets another visible user's password; rejects self-reset. */
  @RequirePermission(PERMISSION.USER_PASSWORD_RESET)
  @Post(':id/reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Reset a user password' })
  @ApiNoContentResponse({ description: 'Password reset; the user must change it after login.' })
  @ApiBadRequestResponse({
    description:
      'The user ID or password is invalid, or CANNOT_RESET_OWN_PASSWORD for a self-reset.',
  })
  @ApiNotFoundResponse({ description: 'User not found or not visible.' })
  resetPassword(
    @CurrentAuth() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ResetPasswordDto,
  ): Promise<void> {
    return this.users.resetPassword(actor, id, body.newPassword);
  }
}
