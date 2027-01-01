/** Exposes private delivery-scoped learning progress for authorized staff. */
import { Controller, Get, Header, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentAuth } from '../auth/decorators/current-auth.decorator.js';
import { RequirePermission } from '../auth/decorators/require-permission.decorator.js';
import { PERMISSION } from '../auth/permissions.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import { ApiProtectedController } from '../common/decorators/api-protected-controller.decorator.js';
import { ProgressQueryDto } from './dto/progress-query.dto.js';
import {
  ProgressStudentDetailDto,
  ProgressStudentListResponseDto,
} from './dto/progress-response.dto.js';
import { ProgressService } from './progress.service.js';

@ApiTags('Teacher progress')
@ApiProtectedController()
@RequirePermission(PERMISSION.DELIVERY_READ)
@ApiForbiddenResponse({ description: 'Requires delivery.read; students are denied.' })
@ApiUnauthorizedResponse({ description: 'Authentication is required.' })
@Controller({ path: 'deliveries/:id/progress/students' })
export class ProgressController {
  constructor(private readonly progress: ProgressService) {}

  /** Lists paginated enrollment progress, including assignment counts and grade average. */
  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'List student learning progress in a delivery',
    description:
      'Defaults to ACTIVE enrollments; only released ACTIVE or ARCHIVED STUDENT lessons are counted, and assignments the student can see or has a grade for.',
  })
  @ApiOkResponse({ type: ProgressStudentListResponseDto })
  @ApiBadRequestResponse({
    description: 'The delivery ID, status, or pagination values are invalid.',
  })
  @ApiNotFoundResponse({
    description: 'Delivery is missing, outside school scope, or not assigned to the teacher.',
  })
  findStudents(
    @CurrentAuth() actor: AuthContext,
    @Param('id', ParseUUIDPipe) deliveryId: string,
    @Query() query: ProgressQueryDto,
  ): Promise<ProgressStudentListResponseDto> {
    return this.progress.findStudents(actor, deliveryId, query);
  }

  /** Reads one student's released lessons, assignment states, grades and feedback in this delivery. */
  @Get(':studentId')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: "Read one enrolled student's delivery progress" })
  @ApiOkResponse({ type: ProgressStudentDetailDto })
  @ApiBadRequestResponse({ description: 'A supplied ID is not a UUID.' })
  @ApiNotFoundResponse({
    description: 'Delivery is not visible or the student is not enrolled in it.',
  })
  findStudent(
    @CurrentAuth() actor: AuthContext,
    @Param('id', ParseUUIDPipe) deliveryId: string,
    @Param('studentId', ParseUUIDPipe) studentId: string,
  ): Promise<ProgressStudentDetailDto> {
    return this.progress.findStudent(actor, deliveryId, studentId);
  }
}
