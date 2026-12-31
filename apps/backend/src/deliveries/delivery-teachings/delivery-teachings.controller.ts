import {
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Put,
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
import { DeliveryLessonTeachingResponseDto } from './delivery-teaching-response.dto.js';
import { DeliveryTeachingsService } from './delivery-teachings.service.js';

/** Marks a delivery's lessons as taught. The marks are read with GET /deliveries/:id/releases. */
@ApiTags('Deliveries')
@ApiProtectedController()
@Controller({ path: 'deliveries' })
export class DeliveryTeachingsController {
  constructor(private readonly deliveryTeachings: DeliveryTeachingsService) {}

  // ─────────────────────────────────────────
  // PUT /deliveries/:id/teachings/lessons/:lessonId — Mark a lesson as taught
  // ─────────────────────────────────────────

  @RequirePermission(PERMISSION.RELEASE_MANAGE)
  @Put(':id/teachings/lessons/:lessonId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Mark a lesson as taught in a delivery',
    description:
      'Works for unreleased and teacher-only lessons, and changes no student progress. Repeating it keeps the first date.',
  })
  @ApiOkResponse({
    description: 'The lesson and when it was first marked as taught.',
    type: DeliveryLessonTeachingResponseDto,
  })
  @ApiBadRequestResponse({ description: 'The delivery or lesson ID is not a UUID.' })
  @ApiNotFoundResponse({ description: 'Delivery or lesson not found in the delivery course.' })
  @ApiConflictResponse({
    description: 'DELIVERY_NOT_ACTIVE, MODULE_NOT_ACTIVE or LESSON_NOT_ACTIVE.',
  })
  @ApiForbiddenResponse({ description: 'Requires release.manage, or SUBSCRIPTION_EXPIRED.' })
  markTaught(
    @CurrentAuth() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('lessonId', ParseUUIDPipe) lessonId: string,
  ): Promise<DeliveryLessonTeachingResponseDto> {
    return this.deliveryTeachings.markTaught(actor, id, lessonId);
  }

  // ─────────────────────────────────────────
  // DELETE /deliveries/:id/teachings/lessons/:lessonId — Undo the taught mark
  // ─────────────────────────────────────────

  @RequirePermission(PERMISSION.RELEASE_MANAGE)
  @Delete(':id/teachings/lessons/:lessonId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Undo marking a lesson as taught' })
  @ApiNoContentResponse({ description: 'The mark was removed or did not exist.' })
  @ApiBadRequestResponse({ description: 'The delivery or lesson ID is not a UUID.' })
  @ApiNotFoundResponse({ description: 'Delivery or lesson not found in the delivery course.' })
  @ApiForbiddenResponse({ description: 'Requires release.manage.' })
  async undoTaught(
    @CurrentAuth() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('lessonId', ParseUUIDPipe) lessonId: string,
  ): Promise<void> {
    await this.deliveryTeachings.undoTaught(actor, id, lessonId);
  }
}
