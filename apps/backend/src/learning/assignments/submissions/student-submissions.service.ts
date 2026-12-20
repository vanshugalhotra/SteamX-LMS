/** Applies access, file validation, and transactional student submission rules. */
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { randomUUID } from 'node:crypto';
import { ItemType } from '../../../generated/prisma/client.js';
import type { AuthContext } from '../../../auth/types/auth-context.js';
import { API_ERROR } from '../../../common/errors/api-errors.js';
import {
  isSubmissionUniqueViolation,
  SUBMISSION_GUARD_REJECTION,
  submissionGuardRejection,
  SubmissionRejectedError,
} from './submission-errors.js';
import type { StudentAssignmentDetailRecord } from '../student-assignments/student-assignments.repository.js';
import { StudentAssignmentsRepository } from '../student-assignments/student-assignments.repository.js';
import { StorageCleanupQueueService } from '../../../storage/storage-cleanup-queue.service.js';
import { StorageObjectNotFoundError, StorageService } from '../../../storage/storage.service.js';
import { assertValidKey, StorageInvalidArgumentError } from '../../../storage/storage-keys.js';
import { LearningAccessService } from '../../learning-access.service.js';
import {
  StudentSubmissionUploadInitRequestDto,
  type StudentSubmissionRequestDto,
} from '../dto/student-submission-request.dto.js';
import type {
  StudentSubmissionFileDownloadDto,
  StudentAssignmentSubmissionDto,
  StudentSubmissionUploadDto,
} from '../dto/student-assignment-response.dto.js';
import { toStudentSubmission } from '../student-assignments/student-assignments.mapper.js';
import { validateSubmissionPayload } from './submission-rules.js';
import {
  StudentSubmissionsRepository,
  SubmissionTargetChangedError,
} from './student-submissions.repository.js';
import type { NewSubmissionFile } from './student-submissions.repository.js';
import {
  extensionForMime,
  fileSizeLimit,
  fileUploadConfig,
  hasExpectedFileMagic,
  MIME_TYPES,
  normalizeContentType,
  SubmissionFileConfigError,
  type SubmissionFileCandidate,
} from './submission-files.js';
import { DOWNLOAD_URL_TTL_SECONDS } from '../../../config/app-constants.js';

/** A pending upload that passed the request-only checks and still needs its S3 checks. */
type PendingSubmissionFile = {
  itemId: string;
  pendingKey: string;
  filename: string;
  config: ReturnType<typeof fileUploadConfig>;
};

/** Submits and replaces complete answer and file sets within the student's delivery scope. */
@Injectable()
export class StudentSubmissionsService {
  constructor(
    private readonly access: LearningAccessService,
    private readonly assignments: StudentAssignmentsRepository,
    private readonly submissions: StudentSubmissionsRepository,
    private readonly storage: StorageService,
    private readonly cleanup: StorageCleanupQueueService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(StudentSubmissionsService.name);
  }

  /** Returns a short-lived direct-to-storage PUT URL without creating a database row. */
  async createUpload(
    auth: AuthContext,
    deliveryId: string,
    assignmentId: string,
    itemId: string,
    body: StudentSubmissionUploadInitRequestDto,
  ): Promise<StudentSubmissionUploadDto> {
    const { access, assignment, studentId } = await this.loadStudentAssignment(
      auth,
      deliveryId,
      assignmentId,
    );
    const item = assignment.items.find(({ id }) => id === itemId);
    if (!item || item.type !== ItemType.FILE_UPLOAD) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }

    const existing = await this.submissions.findSubmissionId({
      assignmentId,
      deliveryId: access.deliveryId,
      schoolId: access.schoolId,
      studentId,
    });
    if (existing && !assignment.allowResubmission) {
      throw new ConflictException(API_ERROR.SUBMISSION_ALREADY_EXISTS);
    }

    const mimeType = body.mimeType.trim().toLowerCase();
    const fileType = MIME_TYPES[mimeType as keyof typeof MIME_TYPES];
    let config: ReturnType<typeof fileUploadConfig>;
    try {
      config = fileUploadConfig(item.config);
    } catch (error) {
      if (error instanceof SubmissionFileConfigError) {
        throw invalidSubmission([{ itemId, rule: 'fileUploadConfigInvalid' }]);
      }
      throw error;
    }
    const sizeLimit = fileSizeLimit(config.maxSizeMb);
    if (
      !fileType ||
      !config.allowedTypes.includes(fileType.category) ||
      !Number.isSafeInteger(body.sizeBytes) ||
      body.sizeBytes <= 0 ||
      body.sizeBytes > sizeLimit
    ) {
      throw invalidSubmission([{ itemId, rule: 'fileTypeOrSizeInvalid' }]);
    }

    if (!body.filename.trim()) {
      throw invalidSubmission([{ itemId, rule: 'filenameRequired' }]);
    }

    const pendingKey = `submissions/${access.schoolId}/pending/${assignmentId}/${studentId}/${randomUUID().toLowerCase()}${fileType.extension}`;
    const upload = await this.storage.createUploadUrl({
      key: pendingKey,
      contentType: mimeType,
      sizeBytes: body.sizeBytes,
    });
    return { pendingKey, ...upload };
  }

  /** Submits the complete answer/file set, retrying a first-submit unique race once. */
  async submit(
    auth: AuthContext,
    deliveryId: string,
    assignmentId: string,
    body: StudentSubmissionRequestDto,
  ): Promise<StudentAssignmentSubmissionDto> {
    const { access, assignment, studentId } = await this.loadStudentAssignment(
      auth,
      deliveryId,
      assignmentId,
    );
    const validation = validateSubmissionPayload(assignment.items, body.answers);
    if (validation.problems.length > 0) {
      throw invalidSubmission(validation.problems);
    }
    const files = await this.validateFiles(
      assignment.items,
      body.files ?? [],
      `submissions/${access.schoolId}/pending/${assignmentId}/${studentId}/`,
    );

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const current = await this.submissions.findSubmissionId({
        assignmentId,
        deliveryId: access.deliveryId,
        schoolId: access.schoolId,
        studentId,
      });
      const submissionId = current?.id ?? randomUUID().toLowerCase();
      const copiedKeys: string[] = [];
      let result: Awaited<ReturnType<StudentSubmissionsRepository['submit']>>;

      try {
        const planned = files.map((file) => ({
          file,
          storageKey: `submissions/${access.schoolId}/${submissionId}/${file.itemId}/${randomUUID().toLowerCase()}${extensionForMime(file.mimeType)}`,
        }));
        copiedKeys.push(...planned.map(({ storageKey }) => storageKey));
        // Parallel copies keep the request short; every copy settles before a failure is
        // rethrown, so the cleanup below never races an in-flight copy.
        const copies = await Promise.allSettled(
          planned.map(({ file, storageKey }) =>
            this.storage.copyObject(file.pendingKey, storageKey),
          ),
        );
        const failedCopy = copies.find((copy) => copy.status === 'rejected');
        if (failedCopy) {
          throw failedCopy.reason;
        }
        const finalFiles: NewSubmissionFile[] = planned.map(({ file, storageKey }) => ({
          itemId: file.itemId,
          filename: file.filename,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
          storageKey,
        }));

        result = await this.submissions.submit({
          submissionId,
          assignmentId,
          deliveryId: access.deliveryId,
          schoolId: access.schoolId,
          studentId,
          answers: validation.answers,
          files: finalFiles,
          itemCount: assignment.items.length,
          isMcq: assignment.items.every((item) => item.type === ItemType.SINGLE_CHOICE),
        });
      } catch (error) {
        await this.enqueueCopiedObjects(copiedKeys, error);
        // HEAD saw the pending upload, but it expired before the copy.
        if (error instanceof StorageObjectNotFoundError) {
          throw new ConflictException(API_ERROR.SUBMISSION_UPLOAD_NOT_COMPLETE);
        }
        if (
          attempt === 0 &&
          (error instanceof SubmissionTargetChangedError || isSubmissionUniqueViolation(error))
        ) {
          continue;
        }
        // The repository's own check, or a trigger when state changed after the pre-checks.
        const rejection =
          error instanceof SubmissionRejectedError
            ? error.rejection
            : submissionGuardRejection(error);
        if (rejection === SUBMISSION_GUARD_REJECTION.RESUBMISSION_DISABLED) {
          throw new ConflictException(API_ERROR.SUBMISSION_ALREADY_EXISTS);
        }
        if (rejection === SUBMISSION_GUARD_REJECTION.COURSE_ACCESS_ENDED) {
          throw new ForbiddenException(API_ERROR.SUBSCRIPTION_EXPIRED);
        }
        if (rejection === SUBMISSION_GUARD_REJECTION.NOT_AVAILABLE) {
          throw new NotFoundException(API_ERROR.NOT_FOUND);
        }
        throw error;
      }

      if (result.unchanged) {
        await this.cleanup.enqueueObjects(copiedKeys);
      } else {
        this.logger.info(
          {
            assignmentId,
            deliveryId: access.deliveryId,
            submissionId,
            fileCount: files.length,
          },
          current?.id ? 'Submission resubmitted' : 'Submission created',
        );
      }
      return toStudentSubmission(result.submission, assignment, new Date());
    }

    throw new Error('Submission retry loop exited unexpectedly.');
  }

  /** Signs a download only after proving the file belongs to this student's own submission. */
  async getStudentFileDownloadUrl(
    auth: AuthContext,
    deliveryId: string,
    assignmentId: string,
    fileId: string,
  ): Promise<StudentSubmissionFileDownloadDto> {
    const { access, studentId } = await this.loadStudentAssignment(auth, deliveryId, assignmentId);
    const file = await this.submissions.findStudentFile({
      fileId,
      assignmentId,
      deliveryId: access.deliveryId,
      schoolId: access.schoolId,
      studentId,
    });
    if (!file) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    return this.storage.createDownloadUrl({
      key: file.storageKey,
      expiresInSeconds: DOWNLOAD_URL_TTL_SECONDS,
      contentType: file.mimeType,
      filename: file.filename,
      disposition: 'attachment',
    });
  }

  private async loadStudentAssignment(auth: AuthContext, deliveryId: string, assignmentId: string) {
    const access = await this.access.assertDeliveryAccess(auth, deliveryId);
    if (access.studentId === undefined) {
      throw new ForbiddenException(API_ERROR.FORBIDDEN);
    }
    const assignment = await this.assignments.findById(
      access.deliveryId,
      access.studentId,
      assignmentId,
    );
    if (!assignment) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    return { access, assignment, studentId: access.studentId };
  }

  private async validateFiles(
    items: StudentAssignmentDetailRecord['items'],
    groups: NonNullable<StudentSubmissionRequestDto['files']>,
    pendingPrefix: string,
  ): Promise<SubmissionFileCandidate[]> {
    const problems: Array<{ itemId: string; rule: string }> = [];
    const itemsById = new Map(items.map((item) => [item.id, item]));
    const groupsByItem = new Map<string, NonNullable<StudentSubmissionRequestDto['files']>>();
    for (const group of groups) {
      const existing = groupsByItem.get(group.itemId) ?? [];
      existing.push(group);
      groupsByItem.set(group.itemId, existing);
      if (!itemsById.has(group.itemId)) {
        problems.push({ itemId: group.itemId, rule: 'unknownItem' });
      }
      if (existing.length > 1) {
        problems.push({ itemId: group.itemId, rule: 'duplicateItem' });
      }
    }

    const candidates: SubmissionFileCandidate[] = [];
    const pendingFiles: PendingSubmissionFile[] = [];
    const pendingKeys = new Set<string>();
    for (const item of items) {
      const groupsForItem = groupsByItem.get(item.id) ?? [];
      if (item.type !== ItemType.FILE_UPLOAD) {
        if (groupsForItem.length > 0) {
          problems.push({ itemId: item.id, rule: 'filesNotAllowed' });
        }
        continue;
      }

      let config: ReturnType<typeof fileUploadConfig>;
      try {
        config = fileUploadConfig(item.config);
      } catch (error) {
        if (error instanceof SubmissionFileConfigError) {
          problems.push({ itemId: item.id, rule: 'fileUploadConfigInvalid' });
          continue;
        }
        throw error;
      }
      const files = groupsForItem[0]?.files ?? [];
      if (files.length === 0) {
        problems.push({ itemId: item.id, rule: 'fileRequired' });
        continue;
      }
      if (files.length > config.maxFiles) {
        problems.push({ itemId: item.id, rule: 'tooManyFiles' });
      }

      for (const file of files) {
        if (!file.filename.trim()) {
          problems.push({ itemId: item.id, rule: 'filenameRequired' });
          continue;
        }
        if (!file.pendingKey.startsWith(pendingPrefix)) {
          problems.push({ itemId: item.id, rule: 'pendingKeyInvalid' });
          continue;
        }
        try {
          assertValidKey(file.pendingKey);
        } catch (error) {
          if (!(error instanceof StorageInvalidArgumentError)) {
            throw error;
          }
          problems.push({ itemId: item.id, rule: 'pendingKeyInvalid' });
          continue;
        }
        if (pendingKeys.has(file.pendingKey)) {
          problems.push({ itemId: item.id, rule: 'duplicatePendingKey' });
          continue;
        }
        pendingKeys.add(file.pendingKey);
        if (files.length > config.maxFiles) {
          continue;
        }
        pendingFiles.push({
          itemId: item.id,
          pendingKey: file.pendingKey,
          filename: file.filename.trim(),
          config,
        });
      }
    }

    // Files are independent, so their S3 checks run in parallel. Results are read in request
    // order, so the first failing file decides the error, as it did when checked one by one.
    const inspections = await Promise.allSettled(
      pendingFiles.map((file) => this.inspectPendingFile(file)),
    );
    for (const inspection of inspections) {
      if (inspection.status === 'rejected') {
        throw inspection.reason;
      }
      if ('rule' in inspection.value) {
        problems.push(inspection.value);
      } else {
        candidates.push(inspection.value);
      }
    }
    if (problems.length > 0) {
      throw invalidSubmission(problems);
    }
    return candidates;
  }

  /**
   * Checks one pending upload's stored type, size and magic bytes.
   * Throws 409 SUBMISSION_UPLOAD_NOT_COMPLETE when the upload is missing.
   */
  private async inspectPendingFile(
    file: PendingSubmissionFile,
  ): Promise<SubmissionFileCandidate | { itemId: string; rule: string }> {
    const invalid = { itemId: file.itemId, rule: 'uploadedFileTypeOrSizeInvalid' };
    const head = await this.storage.head(file.pendingKey);
    if (!head) {
      throw new ConflictException(API_ERROR.SUBMISSION_UPLOAD_NOT_COMPLETE);
    }
    const mimeType = normalizeContentType(head.contentType);
    const fileType = MIME_TYPES[mimeType as keyof typeof MIME_TYPES];
    if (
      !fileType ||
      !file.config.allowedTypes.includes(fileType.category) ||
      head.sizeBytes <= 0 ||
      head.sizeBytes > fileSizeLimit(file.config.maxSizeMb)
    ) {
      return invalid;
    }
    const prefix = await this.readPendingPrefix(file.pendingKey);
    if (!hasExpectedFileMagic(mimeType, prefix)) {
      return invalid;
    }
    return {
      itemId: file.itemId,
      pendingKey: file.pendingKey,
      filename: file.filename,
      mimeType,
      sizeBytes: head.sizeBytes,
    };
  }

  /** Reads the magic bytes; a pending upload that expired after HEAD answers like a missing one. */
  private async readPendingPrefix(pendingKey: string): Promise<Buffer> {
    try {
      return await this.storage.readFirstBytes(pendingKey, 12);
    } catch (error) {
      if (error instanceof StorageObjectNotFoundError) {
        throw new ConflictException(API_ERROR.SUBMISSION_UPLOAD_NOT_COMPLETE);
      }
      throw error;
    }
  }

  private async enqueueCopiedObjects(keys: string[], cause: unknown): Promise<void> {
    if (keys.length === 0) {
      return;
    }
    try {
      await this.cleanup.enqueueObjects(keys);
    } catch (cleanupError) {
      throw new AggregateError(
        [cause, cleanupError],
        'Submission failed and copied objects could not be queued for cleanup.',
      );
    }
  }
}

function invalidSubmission(details: Array<{ itemId: string; rule: string }>) {
  return new UnprocessableEntityException({
    ...API_ERROR.SUBMISSION_INVALID,
    details,
  });
}
