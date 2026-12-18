/** Exposes student assignment submission and file access routes. */
import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { CurrentAuth } from '../../../auth/decorators/current-auth.decorator.js';
import { RequirePermission } from '../../../auth/decorators/require-permission.decorator.js';
import { PERMISSION } from '../../../auth/permissions.js';
import type { AuthContext } from '../../../auth/types/auth-context.js';
import { ApiProtectedController } from '../../../common/decorators/api-protected-controller.decorator.js';
import {
  StudentAssignmentSubmissionDto,
  StudentSubmissionFileDownloadDto,
  StudentSubmissionUploadDto,
} from '../dto/student-assignment-response.dto.js';
import {
  StudentSubmissionRequestDto,
  StudentSubmissionUploadInitRequestDto,
} from '../dto/student-submission-request.dto.js';
import { StudentSubmissionsService } from './student-submissions.service.js';

@ApiTags('Learning assignments')
@ApiProtectedController()
@RequirePermission(PERMISSION.LEARNING_READ)
@ApiForbiddenResponse({
  description: 'The caller must be a student with learning.read and an active subscription.',
})
@ApiUnauthorizedResponse({ description: 'Authentication is required.' })
@Controller({ path: 'learning/deliveries/:id/assignments' })
export class StudentSubmissionsController {
  constructor(private readonly submissions: StudentSubmissionsService) {}

  // ─────────────────────────────────────────
  // POST /learning/deliveries/:id/assignments/:assignmentId/items/:itemId/submission-files — Init upload
  // ─────────────────────────────────────────
  /** Creates a direct-to-storage upload URL for one FILE_UPLOAD assignment item. */
  @Post(':assignmentId/items/:itemId/submission-files')
  @Header('Cache-Control', 'private, no-store')
  @RequirePermission(PERMISSION.SUBMISSION_SUBMIT)
  @ApiOperation({
    summary: 'Initialize a student assignment file upload',
    description:
      'Checks assignment visibility, active enrollment, subscription, item type, configured MIME type, and size before returning a one-shot S3 PUT URL. No database row is created.',
  })
  @ApiCreatedResponse({ type: StudentSubmissionUploadDto })
  @ApiBadRequestResponse({ description: 'An ID or upload request field is invalid.' })
  @ApiUnprocessableEntityResponse({
    description: 'SUBMISSION_INVALID when the item does not accept this file type or size.',
  })
  @ApiNotFoundResponse({ description: 'Delivery, assignment, or file item is not visible.' })
  @ApiForbiddenResponse({
    description: 'Requires submission.submit for a student with current course access.',
  })
  createSubmissionUpload(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) deliveryId: string,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() body: StudentSubmissionUploadInitRequestDto,
  ): Promise<StudentSubmissionUploadDto> {
    return this.submissions.createUpload(auth, deliveryId, assignmentId, itemId, body);
  }

  // ─────────────────────────────────────────
  // PUT /learning/deliveries/:id/assignments/:assignmentId/submission — Submit answers
  // ─────────────────────────────────────────
  /** Creates or replaces this student's complete answer set. */
  @Put(':assignmentId/submission')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store')
  @RequirePermission(PERMISSION.SUBMISSION_SUBMIT)
  @ApiOperation({
    summary: "Submit or replace a student's assignment answers",
    description:
      'Submits one answer for every text or multiple-choice item and a file list for every FILE_UPLOAD item. Files are staged directly in S3, verified by HEAD, copied to final keys, and committed atomically with answers. A changed submission replaces the prior full set only when allowResubmission is enabled, clearing any previous grade. Multiple-choice work is auto-graded; its grade is null in responses while resubmission is enabled and the due date has not passed.',
  })
  @ApiOkResponse({ type: StudentAssignmentSubmissionDto })
  @ApiBadRequestResponse({ description: 'The request shape or either UUID is invalid.' })
  @ApiUnprocessableEntityResponse({
    description: 'SUBMISSION_INVALID with per-item details.',
  })
  @ApiConflictResponse({
    description: 'SUBMISSION_ALREADY_EXISTS or SUBMISSION_UPLOAD_NOT_COMPLETE.',
  })
  @ApiNotFoundResponse({ description: 'Delivery or assignment is not visible.' })
  @ApiForbiddenResponse({
    description: 'Requires submission.submit for a student with a current course subscription.',
  })
  submit(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) deliveryId: string,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
    @Body() body: StudentSubmissionRequestDto,
  ): Promise<StudentAssignmentSubmissionDto> {
    return this.submissions.submit(auth, deliveryId, assignmentId, body);
  }

  // ─────────────────────────────────────────
  // GET /learning/deliveries/:id/assignments/:assignmentId/submission/files/:fileId/download — Download own file
  // ─────────────────────────────────────────
  /** Returns a short-lived attachment URL for a file in this student's own submission. */
  @Get(':assignmentId/submission/files/:fileId/download')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Download a file from the authenticated student submission',
    description:
      'Only files in the caller’s own visible submission are accessible. The returned short-lived URL uses attachment content disposition.',
  })
  @ApiOkResponse({ type: StudentSubmissionFileDownloadDto })
  @ApiBadRequestResponse({ description: 'A supplied ID is not a UUID.' })
  @ApiNotFoundResponse({
    description: 'Delivery, assignment, or own submission file is not found.',
  })
  getSubmissionFileDownload(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) deliveryId: string,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
  ): Promise<StudentSubmissionFileDownloadDto> {
    return this.submissions.getStudentFileDownloadUrl(auth, deliveryId, assignmentId, fileId);
  }
}
