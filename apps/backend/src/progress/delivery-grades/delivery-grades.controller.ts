/** Exposes a delivery's grade table to its teachers and to admins. */
import { Controller, Get, Header, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiForbiddenResponse,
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
import { DeliveryGradesQueryDto } from './dto/delivery-grades-query.dto.js';
import { DeliveryGradesResponseDto } from './dto/delivery-grades-response.dto.js';
import { DeliveryGradesService } from './delivery-grades.service.js';

@ApiTags('Teacher progress')
@ApiProtectedController()
@RequirePermission(PERMISSION.DELIVERY_READ)
@ApiForbiddenResponse({ description: 'Requires delivery.read; students are denied.' })
@Controller({ path: 'deliveries/:id/grades' })
export class DeliveryGradesController {
  constructor(private readonly grades: DeliveryGradesService) {}

  // ─────────────────────────────────────────
  // GET /deliveries/:id/grades — Grade table
  // ─────────────────────────────────────────

  /** Lists active students with their grade for each assignment, plus averages. */
  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Read the grade table of a delivery',
    description:
      'ACTIVE enrollments by name. An assignment counts for a student who can see it or has a grade for it. Multiple-choice scores are included before the due date, so do not show this to students.',
  })
  @ApiOkResponse({ type: DeliveryGradesResponseDto })
  @ApiBadRequestResponse({ description: 'The delivery ID, class or pagination is invalid.' })
  @ApiNotFoundResponse({
    description: 'Delivery is missing, outside school scope, or not assigned to the teacher.',
  })
  findGrades(
    @CurrentAuth() actor: AuthContext,
    @Param('id', ParseUUIDPipe) deliveryId: string,
    @Query() query: DeliveryGradesQueryDto,
  ): Promise<DeliveryGradesResponseDto> {
    return this.grades.findGrades(actor, deliveryId, query);
  }
}
