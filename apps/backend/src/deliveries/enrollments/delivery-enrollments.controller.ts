import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentAuth } from '../../auth/decorators/current-auth.decorator.js';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator.js';
import { PERMISSION } from '../../auth/permissions.js';
import type { AuthContext } from '../../auth/types/auth-context.js';
import { ApiProtectedController } from '../../common/decorators/api-protected-controller.decorator.js';
import { DeliveryEnrollmentListQueryDto } from './dto/delivery-enrollment-list-query.dto.js';
import { DeliveryEnrollmentListResponseDto } from './dto/delivery-enrollment-response.dto.js';
import { EnrollDeliveryStudentsDto } from './dto/enroll-delivery-students.dto.js';
import { EnrollmentCountsResponseDto } from './dto/enrollment-counts-response.dto.js';
import { EnrollableStudentQueryDto } from './dto/enrollable-student-query.dto.js';
import { EnrollableStudentListResponseDto } from './dto/enrollable-student-response.dto.js';
import { DeliveryEnrollmentsService } from './delivery-enrollments.service.js';

/** Provides enrollment writes and reads for deliveries. */
@ApiTags('Deliveries')
@ApiProtectedController()
@ApiForbiddenResponse({
  description: 'Requires enrollment.manage; students and ungranted callers are denied.',
})
@Controller({ path: 'deliveries' })
export class DeliveryEnrollmentsController {
  constructor(private readonly deliveryEnrollments: DeliveryEnrollmentsService) {}

  // ─────────────────────────────────────────
  // POST /deliveries/:id/enrollments — Enroll students
  // ─────────────────────────────────────────

  /**
   * Enrolls the supplied students after service validation of every requested profile.
   * @param actor Authenticated actor whose school and active teacher assignment scope the delivery.
   * @param id Delivery UUID.
   * @param body Student IDs to enroll.
   * @returns Counts of newly enrolled, reactivated, and already-active students.
   * @throws ForbiddenException SUBSCRIPTION_EXPIRED when the course subscription is not current.
   */
  @RequirePermission(PERMISSION.ENROLLMENT_MANAGE)
  @Post(':id/enrollments')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Enroll students in a delivery' })
  @ApiOkResponse({ description: 'Enrollment counts.', type: EnrollmentCountsResponseDto })
  @ApiBadRequestResponse({ description: 'The delivery ID or student IDs are invalid.' })
  @ApiNotFoundResponse({ description: 'Delivery or one or more students not found.' })
  @ApiConflictResponse({ description: 'DELIVERY_NOT_ACTIVE or STUDENT_NOT_ACTIVE.' })
  @ApiForbiddenResponse({ description: 'Permission denied or SUBSCRIPTION_EXPIRED.' })
  enroll(
    @CurrentAuth() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: EnrollDeliveryStudentsDto,
  ): Promise<EnrollmentCountsResponseDto> {
    return this.deliveryEnrollments.enroll(actor, id, body.studentIds);
  }

  // ─────────────────────────────────────────
  // GET /deliveries/:id/enrollments — List enrollments
  // ─────────────────────────────────────────

  /**
   * Lists delivery enrollments, defaulting to all statuses, sorted by student name.
   * @param actor Authenticated actor whose school and active teacher assignment scope the delivery.
   * @param id Delivery UUID.
   * @param query Optional filters, search, sort and page settings.
   * @returns The paginated enrollment list.
   */
  @RequirePermission(PERMISSION.ENROLLMENT_MANAGE)
  @Get(':id/enrollments')
  @ApiOperation({ summary: 'List delivery enrollments' })
  @ApiOkResponse({
    description: 'Paginated enrollment list.',
    type: DeliveryEnrollmentListResponseDto,
  })
  @ApiBadRequestResponse({ description: 'The delivery ID or query is invalid.' })
  @ApiNotFoundResponse({ description: 'Delivery not found.' })
  findMany(
    @CurrentAuth() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: DeliveryEnrollmentListQueryDto,
  ): Promise<DeliveryEnrollmentListResponseDto> {
    return this.deliveryEnrollments.findMany(actor, id, query);
  }

  // ─────────────────────────────────────────
  // GET /deliveries/:id/enrollable-students — Enrollment picker
  // ─────────────────────────────────────────

  /**
   * Lists ACTIVE students of the delivery's school who are not actively enrolled in it.
   * Uses enrollment.manage on purpose; there is no separate picker permission.
   * @param actor Authenticated actor whose school and active teacher assignment scope the delivery.
   * @param id Delivery UUID.
   * @param query Optional class filter, search and page settings.
   * @returns Paginated picker rows.
   */
  @RequirePermission(PERMISSION.ENROLLMENT_MANAGE)
  @Get(':id/enrollable-students')
  @ApiOperation({ summary: 'List students to enroll in a delivery' })
  @ApiOkResponse({
    description:
      'Paginated students: id, name, SteamX ID, class section and any earlier enrollment here.',
    type: EnrollableStudentListResponseDto,
  })
  @ApiBadRequestResponse({ description: 'The delivery ID or query is invalid.' })
  @ApiNotFoundResponse({ description: 'Delivery not found.' })
  findEnrollable(
    @CurrentAuth() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: EnrollableStudentQueryDto,
  ): Promise<EnrollableStudentListResponseDto> {
    return this.deliveryEnrollments.findEnrollable(actor, id, query);
  }

  // ─────────────────────────────────────────
  // DELETE /deliveries/:id/enrollments/:studentId — Remove an enrollment
  // ─────────────────────────────────────────

  /**
   * Removes an active enrollment without deleting its record; an already removed row is a no-op.
   * @param actor Authenticated actor whose school and active teacher assignment scope the delivery.
   * @param id Delivery UUID.
   * @param studentId Student UUID.
   */
  @RequirePermission(PERMISSION.ENROLLMENT_MANAGE)
  @Delete(':id/enrollments/:studentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a student from a delivery' })
  @ApiNoContentResponse({ description: 'Enrollment removed or already removed.' })
  @ApiBadRequestResponse({ description: 'The delivery or student ID is invalid.' })
  @ApiNotFoundResponse({ description: 'Delivery or enrollment not found.' })
  @ApiConflictResponse({
    description:
      'ENROLLMENT_NOT_ACTIVE: completed enrollments cannot be removed. Already-REMOVED enrollments return 204.',
  })
  async remove(
    @CurrentAuth() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('studentId', ParseUUIDPipe) studentId: string,
  ): Promise<void> {
    await this.deliveryEnrollments.remove(actor, id, studentId);
  }
}
