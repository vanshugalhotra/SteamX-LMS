/** Applies access, file validation, and transactional student submission rules. */
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ItemType } from '../../generated/prisma/client.js';
import type { AuthContext } from '../../auth/types/auth-context.js';
import { API_ERROR } from '../../common/errors/api-errors.js';
import {
  getPostgresCode,
  getPrismaReason,
  isPrismaKnownError,
} from '../../common/errors/prisma-error.js';
import type { StudentAssignmentDetailRecord } from './student-assignments.repository.js';
import { StudentAssignmentsRepository } from './student-assignments.repository.js';
import { StorageCleanupQueueService } from '../../storage/storage-cleanup-queue.service.js';
import { MAX_SUBMISSION_FILE_BYTES, StorageService } from '../../storage/storage.service.js';
import { assertValidKey, StorageInvalidArgumentError } from '../../storage/storage-keys.js';
import { LearningAccessService } from '../learning-access.service.js';
import {
  StudentSubmissionUploadInitRequestDto,
  type StudentSubmissionRequestDto,
} from './dto/student-submission-request.dto.js';
import type {
  StudentSubmissionFileDownloadDto,
  StudentAssignmentSubmissionDto,
  StudentSubmissionUploadDto,
} from './dto/student-assignment-response.dto.js';
import { toStudentSubmission } from './student-assignments.mapper.js';
import { validateSubmissionPayload } from './submission-rules.js';
import {
  StudentSubmissionsRepository,
  SubmissionTargetChangedError,
} from './student-submissions.repository.js';
import type { NewSubmissionFile } from './student-submissions.repository.js';

const DOWNLOAD_URL_TTL_SECONDS = 300;
const MEBIBYTE = 1024 * 1024;
const MIME_TYPES = {
  'application/pdf': { category: 'PDF', extension: '.pdf' },
  'image/jpeg': { category: 'IMAGE', extension: '.jpg' },
  'image/png': { category: 'IMAGE', extension: '.png' },
  'image/webp': { category: 'IMAGE', extension: '.webp' },
} as const;

type SubmissionFileCandidate = {
  itemId: string;
  pendingKey: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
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
  ) {}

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

    const mimeType = body.mimeType.trim().toLowerCase();
    const fileType = MIME_TYPES[mimeType as keyof typeof MIME_TYPES];
    const config = fileUploadConfig(item.config);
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
        const finalFiles: NewSubmissionFile[] = [];
        for (const file of files) {
          const storageKey = `submissions/${access.schoolId}/${submissionId}/${file.itemId}/${randomUUID().toLowerCase()}${extensionForMime(file.mimeType)}`;
          copiedKeys.push(storageKey);
          await this.storage.copyObject(file.pendingKey, storageKey);
          finalFiles.push({
            itemId: file.itemId,
            filename: file.filename,
            mimeType: file.mimeType,
            sizeBytes: file.sizeBytes,
            storageKey,
          });
        }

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
        if (
          attempt === 0 &&
          (error instanceof SubmissionTargetChangedError || isSubmissionUniqueViolation(error))
        ) {
          continue;
        }
        if (isResubmissionDisabledViolation(error)) {
          throw new ConflictException(API_ERROR.SUBMISSION_ALREADY_EXISTS);
        }
        if (isSubmissionGuardViolation(error)) {
          throw new NotFoundException(API_ERROR.NOT_FOUND);
        }
        throw error;
      }

      if (result.unchanged) {
        await this.cleanup.enqueueObjects(copiedKeys);
      }
      return toStudentSubmission(result.submission, assignment.dueAt, new Date());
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
    const pendingKeys = new Set<string>();
    for (const item of items) {
      const groupsForItem = groupsByItem.get(item.id) ?? [];
      if (item.type !== ItemType.FILE_UPLOAD) {
        if (groupsForItem.length > 0) {
          problems.push({ itemId: item.id, rule: 'filesNotAllowed' });
        }
        continue;
      }

      const config = fileUploadConfig(item.config);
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

        const head = await this.storage.head(file.pendingKey);
        if (!head) {
          throw new ConflictException(API_ERROR.SUBMISSION_UPLOAD_NOT_COMPLETE);
        }
        const mimeType = normalizeContentType(head.contentType);
        const fileType = MIME_TYPES[mimeType as keyof typeof MIME_TYPES];
        if (
          !fileType ||
          !config.allowedTypes.includes(fileType.category) ||
          head.sizeBytes <= 0 ||
          head.sizeBytes > fileSizeLimit(config.maxSizeMb)
        ) {
          problems.push({ itemId: item.id, rule: 'uploadedFileTypeOrSizeInvalid' });
          continue;
        }
        candidates.push({
          itemId: item.id,
          pendingKey: file.pendingKey,
          filename: file.filename.trim(),
          mimeType,
          sizeBytes: head.sizeBytes,
        });
      }
    }
    if (problems.length > 0) {
      throw invalidSubmission(problems);
    }
    return candidates;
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

function fileUploadConfig(config: unknown): {
  maxFiles: number;
  maxSizeMb: number;
  allowedTypes: string[];
} {
  if (
    config === null ||
    typeof config !== 'object' ||
    Array.isArray(config) ||
    !('maxFiles' in config) ||
    !('maxSizeMb' in config) ||
    !('allowedTypes' in config) ||
    typeof config.maxFiles !== 'number' ||
    typeof config.maxSizeMb !== 'number' ||
    !Array.isArray(config.allowedTypes) ||
    !config.allowedTypes.every((type) => typeof type === 'string')
  ) {
    throw new Error('Expected a valid FILE_UPLOAD item configuration.');
  }
  return {
    maxFiles: config.maxFiles,
    maxSizeMb: config.maxSizeMb,
    allowedTypes: config.allowedTypes,
  };
}

function fileSizeLimit(maxSizeMb: number): number {
  return Math.min(maxSizeMb * MEBIBYTE, MAX_SUBMISSION_FILE_BYTES);
}

function normalizeContentType(contentType: string): string {
  return contentType.split(';', 1)[0]!.trim().toLowerCase();
}

function extensionForMime(mimeType: string): string {
  const fileType = MIME_TYPES[mimeType as keyof typeof MIME_TYPES];
  if (!fileType) {
    throw new Error('Expected a supported submission file MIME type.');
  }
  return fileType.extension;
}

function invalidSubmission(details: Array<{ itemId: string; rule: string }>) {
  return new UnprocessableEntityException({
    ...API_ERROR.SUBMISSION_INVALID,
    details,
  });
}

function isSubmissionUniqueViolation(error: unknown): boolean {
  if (getPostgresCode(error) === '23505') {
    const reason = getPrismaReason(error).toLowerCase();
    return (
      reason.includes('submissions') && reason.includes('assignment') && reason.includes('student')
    );
  }
  if (!isPrismaKnownError(error) || error.code !== 'P2002') {
    return false;
  }
  const target = JSON.stringify(error.meta ?? '').toLowerCase();
  return target.includes('assignment') && target.includes('student');
}

function isResubmissionDisabledViolation(error: unknown): boolean {
  return (
    getPostgresCode(error) === '23000' &&
    collectErrorText(error).includes('assignment does not allow resubmission')
  );
}

function isSubmissionGuardViolation(error: unknown): boolean {
  const text = collectErrorText(error);
  return (
    getPostgresCode(error) === '23000' &&
    (text.includes('trg_submissions_validate_insert') ||
      text.includes('submissions require a published assignment') ||
      text.includes('submissions require an active enrollment') ||
      text.includes('submissions require current course access'))
  );
}

function collectErrorText(value: unknown, depth = 0): string {
  if (depth > 4 || value === null || typeof value !== 'object') {
    return '';
  }
  if (value instanceof Error) {
    return `${value.message} ${collectErrorText(value.cause, depth + 1)}`;
  }
  const record = value as Record<string, unknown>;
  const fields = [
    'message',
    'constraint',
    'detail',
    'cause',
    'driverAdapterError',
    'reason',
    'meta',
  ];
  return fields
    .map((field) => {
      const entry = record[field];
      return typeof entry === 'string' ? entry : collectErrorText(entry, depth + 1);
    })
    .join(' ')
    .toLowerCase();
}
