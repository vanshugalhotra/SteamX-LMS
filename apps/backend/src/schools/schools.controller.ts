import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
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
import type { AuthContext } from '../auth/types/auth-context.js';
import { PERMISSION } from '../auth/permissions.js';
import { ApiProtectedController } from '../common/decorators/api-protected-controller.decorator.js';
import { CreateSchoolDto } from './dto/create-school.dto.js';
import { SchoolListQueryDto } from './dto/school-list-query.dto.js';
import { SchoolListResponseDto } from './dto/school-list-response.dto.js';
import { SchoolResponseDto } from './dto/school-response.dto.js';
import { UpdateSchoolDto } from './dto/update-school.dto.js';
import { UpdateSchoolStatusDto } from './dto/update-school-status.dto.js';
import { PurgeSchoolDto } from './dto/purge-school.dto.js';
import { SchoolPurgeResponseDto } from './dto/school-purge-response.dto.js';
import { SchoolsService } from './schools.service.js';

/** Declares school-management routes and delegates authorization-sensitive behavior to SchoolsService. */
@ApiTags('Schools')
@ApiProtectedController()
@ApiForbiddenResponse({
  description: 'The required permission is missing, or Origin is invalid.',
})
@Controller({ path: 'schools' })
export class SchoolsController {
  /** Injects the service that enforces school access and lifecycle rules. */
  constructor(private readonly schools: SchoolsService) {}

  // ─────────────────────────────────────────
  // POST /schools — Create a school
  // ─────────────────────────────────────────

  /** Creates a school; only platform staff may do so, even if another user has the permission. */
  @RequirePermission(PERMISSION.SCHOOL_MANAGE)
  @Post()
  @ApiOperation({ summary: 'Create a school' })
  @ApiCreatedResponse({ description: 'School created.', type: SchoolResponseDto })
  @ApiBadRequestResponse({ description: 'School details are invalid.' })
  @ApiConflictResponse({
    description: 'A school with this code already exists.',
  })
  create(
    @CurrentAuth() actor: AuthContext,
    @Body() body: CreateSchoolDto,
  ): Promise<SchoolResponseDto> {
    return this.schools.create(actor, body);
  }

  // ─────────────────────────────────────────
  // GET /schools — List schools
  // ─────────────────────────────────────────

  /** Returns a page of schools within the caller's resolved scope and optional filters. */
  @RequirePermission(PERMISSION.SCHOOL_READ)
  @Get()
  @ApiOperation({ summary: 'List schools' })
  @ApiOkResponse({ description: 'Paginated schools.', type: SchoolListResponseDto })
  @ApiBadRequestResponse({
    description: 'Query parameters are invalid.',
  })
  findMany(
    @CurrentAuth() actor: AuthContext,
    @Query() query: SchoolListQueryDto,
  ): Promise<SchoolListResponseDto> {
    return this.schools.findMany(actor, query);
  }

  // ─────────────────────────────────────────
  // GET /schools/:id — Get a school
  // ─────────────────────────────────────────

  /** Returns a school in the caller's scope; foreign and missing school IDs both return 404. */
  @RequirePermission(PERMISSION.SCHOOL_READ)
  @Get(':id')
  @ApiOperation({ summary: 'Get a school' })
  @ApiOkResponse({ description: 'School details.', type: SchoolResponseDto })
  @ApiBadRequestResponse({ description: 'The school ID is not a UUID.' })
  @ApiNotFoundResponse({ description: 'School not found.' })
  findById(
    @CurrentAuth() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SchoolResponseDto> {
    return this.schools.findById(actor, id);
  }

  // ─────────────────────────────────────────
  // PATCH /schools/:id — Update a school
  // ─────────────────────────────────────────

  /** Updates allowed school details; the school code cannot be changed through this route. */
  @RequirePermission(PERMISSION.SCHOOL_MANAGE)
  @Patch(':id')
  @ApiOperation({ summary: 'Update a school' })
  @ApiOkResponse({ description: 'School updated.', type: SchoolResponseDto })
  @ApiBadRequestResponse({
    description: 'The school ID or update body is invalid.',
  })
  @ApiNotFoundResponse({ description: 'School not found.' })
  update(
    @CurrentAuth() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateSchoolDto,
  ): Promise<SchoolResponseDto> {
    return this.schools.update(actor, id, body);
  }

  // ─────────────────────────────────────────
  // PATCH /schools/:id/status — Update status
  // ─────────────────────────────────────────

  /** Updates the school status; repeating its current status returns the unchanged school. */
  @RequirePermission(PERMISSION.SCHOOL_MANAGE)
  @Patch(':id/status')
  @ApiOperation({ summary: 'Update a school status' })
  @ApiOkResponse({ description: 'School status updated.', type: SchoolResponseDto })
  @ApiBadRequestResponse({
    description: 'The school ID or status is invalid.',
  })
  @ApiNotFoundResponse({ description: 'School not found.' })
  updateStatus(
    @CurrentAuth() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateSchoolStatusDto,
  ): Promise<SchoolResponseDto> {
    return this.schools.updateStatus(actor, id, body.status);
  }

  // ─────────────────────────────────────────
  // POST /schools/:id/purge — Permanently purge an inactive school
  // ─────────────────────────────────────────

  /** Permanently removes a school's operational data after exact code confirmation. */
  @RequirePermission(PERMISSION.SCHOOL_PURGE)
  @Post(':id/purge')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Permanently purge an inactive school' })
  @ApiOkResponse({ description: 'Rows deleted per table.', type: SchoolPurgeResponseDto })
  @ApiBadRequestResponse({ description: 'The confirmation code is invalid or mismatched.' })
  @ApiNotFoundResponse({ description: 'School not found.' })
  @ApiConflictResponse({
    description: 'The school is active or has a subscription that has not expired.',
  })
  purge(
    @CurrentAuth() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: PurgeSchoolDto,
  ): Promise<SchoolPurgeResponseDto> {
    return this.schools.purge(actor, id, body.confirmSchoolCode);
  }

  // ─────────────────────────────────────────
  // DELETE /schools/:id — Delete an unused school
  // ─────────────────────────────────────────

  /** Deletes an unused school; users, subscriptions, or deliveries produce a conflict. */
  @RequirePermission(PERMISSION.SCHOOL_MANAGE)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an unused school' })
  @ApiNoContentResponse({ description: 'School deleted.' })
  @ApiBadRequestResponse({ description: 'The school ID is not a UUID.' })
  @ApiNotFoundResponse({ description: 'School not found.' })
  @ApiConflictResponse({ description: 'School still has dependent records.' })
  delete(@CurrentAuth() actor: AuthContext, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.schools.delete(actor, id);
  }
}
