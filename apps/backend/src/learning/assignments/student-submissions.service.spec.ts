import { ConflictException, UnprocessableEntityException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { vi } from 'vitest';
import { ItemType, UserType } from '../../generated/prisma/client.js';
import { StudentSubmissionsService } from './student-submissions.service.js';
import { InMemoryStorageService } from '../../../test/support/in-memory-storage.service.js';
import type { StudentAssignmentDetailRecord } from '../../assignments/delivery/delivery-assignments.service.js';

const SCHOOL_ID = '123e4567-e89b-12d3-a456-426614174000';
const DELIVERY_ID = '123e4567-e89b-12d3-a456-426614174001';
const ASSIGNMENT_ID = '123e4567-e89b-12d3-a456-426614174002';
const STUDENT_ID = '123e4567-e89b-12d3-a456-426614174003';
const ITEM_ID = '123e4567-e89b-12d3-a456-426614174004';
const OTHER_SCHOOL_ID = '123e4567-e89b-12d3-a456-426614174005';
const OTHER_ASSIGNMENT_ID = '123e4567-e89b-12d3-a456-426614174006';
const PENDING_PREFIX = `submissions/${SCHOOL_ID}/pending/${ASSIGNMENT_ID}/${STUDENT_ID}/`;

describe('StudentSubmissionsService file handling', () => {
  it('rejects upload init size and MIME outside the item configuration', async () => {
    const harness = createHarness();

    await expect(
      harness.service.createUpload(harness.auth, DELIVERY_ID, ASSIGNMENT_ID, ITEM_ID, {
        filename: 'report.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024 * 1024 + 1,
      }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    await expect(
      harness.service.createUpload(harness.auth, DELIVERY_ID, ASSIGNMENT_ID, ITEM_ID, {
        filename: 'report.png',
        mimeType: 'image/png',
        sizeBytes: 10,
      }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(harness.submissions.submit).not.toHaveBeenCalled();
  });

  it('rejects too many files and pending keys belonging to a different scope', async () => {
    const harness = createHarness();
    const many = [1, 2, 3].map(() => ({
      pendingKey: `${PENDING_PREFIX}${randomUUID()}.pdf`,
      filename: 'report.pdf',
    }));

    await expect(
      harness.service.submit(harness.auth, DELIVERY_ID, ASSIGNMENT_ID, {
        answers: [],
        files: [{ itemId: ITEM_ID, files: many }],
      }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);

    const foreignKey = `submissions/${OTHER_SCHOOL_ID}/pending/${ASSIGNMENT_ID}/${STUDENT_ID}/${randomUUID()}.pdf`;
    await expect(
      harness.service.submit(harness.auth, DELIVERY_ID, ASSIGNMENT_ID, {
        answers: [],
        files: [{ itemId: ITEM_ID, files: [{ pendingKey: foreignKey, filename: 'report.pdf' }] }],
      }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);

    const otherAssignmentKey = `submissions/${SCHOOL_ID}/pending/${OTHER_ASSIGNMENT_ID}/${STUDENT_ID}/${randomUUID()}.pdf`;
    await expect(
      harness.service.submit(harness.auth, DELIVERY_ID, ASSIGNMENT_ID, {
        answers: [],
        files: [
          { itemId: ITEM_ID, files: [{ pendingKey: otherAssignmentKey, filename: 'report.pdf' }] },
        ],
      }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(harness.storage.keys()).toEqual([]);
  });

  it('rejects missing objects and HEAD metadata over the configured size or wrong type', async () => {
    const harness = createHarness();
    const missingKey = `${PENDING_PREFIX}${randomUUID()}.pdf`;

    await expect(
      harness.service.submit(harness.auth, DELIVERY_ID, ASSIGNMENT_ID, {
        answers: [],
        files: [{ itemId: ITEM_ID, files: [{ pendingKey: missingKey, filename: 'report.pdf' }] }],
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    const oversizedKey = `${PENDING_PREFIX}${randomUUID()}.pdf`;
    harness.storage.simulateUpload(oversizedKey, {
      bytes: Buffer.from('large'),
      sizeBytes: 1024 * 1024 + 1,
      contentType: 'application/pdf',
    });
    const wrongTypeKey = `${PENDING_PREFIX}${randomUUID()}.pdf`;
    harness.storage.simulateUpload(wrongTypeKey, {
      bytes: Buffer.from('wrong type'),
      contentType: 'image/png',
    });

    for (const pendingKey of [oversizedKey, wrongTypeKey]) {
      await expect(
        harness.service.submit(harness.auth, DELIVERY_ID, ASSIGNMENT_ID, {
          answers: [],
          files: [{ itemId: ITEM_ID, files: [{ pendingKey, filename: 'report.pdf' }] }],
        }),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
    }
    expect(harness.submissions.submit).not.toHaveBeenCalled();
  });

  it('queues copied final objects when the submission transaction fails', async () => {
    const harness = createHarness();
    const pendingKey = `${PENDING_PREFIX}${randomUUID()}.pdf`;
    harness.storage.simulateUpload(pendingKey, {
      bytes: Buffer.from('%PDF-1.4'),
      contentType: 'application/pdf',
    });
    const failure = new Error('transaction failed');
    harness.submissions.submit.mockRejectedValueOnce(failure);

    await expect(
      harness.service.submit(harness.auth, DELIVERY_ID, ASSIGNMENT_ID, {
        answers: [],
        files: [{ itemId: ITEM_ID, files: [{ pendingKey, filename: 'report.pdf' }] }],
      }),
    ).rejects.toBe(failure);

    const finalKeys = harness.storage.keys(`submissions/${SCHOOL_ID}/`);
    expect(finalKeys).toHaveLength(2);
    expect(finalKeys).toContain(pendingKey);
    const copiedKey = finalKeys.find((key) => key !== pendingKey)!;
    expect(copiedKey).toMatch(
      new RegExp(`^submissions/${SCHOOL_ID}/[0-9a-f-]+/${ITEM_ID}/[0-9a-f-]+\\.pdf$`),
    );
    expect(harness.cleanup.enqueueObjects).toHaveBeenCalledWith([copiedKey]);
  });
});

function createHarness() {
  const auth = {
    userId: STUDENT_ID,
    steamxId: 'TEST-STUDENT',
    name: 'Test Student',
    roleKey: 'student',
    userType: UserType.STUDENT,
    schoolId: SCHOOL_ID,
    mustChangePassword: false,
  } as const;
  const access = {
    assertDeliveryAccess: vi.fn().mockResolvedValue({
      role: 'STUDENT',
      schoolId: SCHOOL_ID,
      deliveryId: DELIVERY_ID,
      courseId: '123e4567-e89b-12d3-a456-426614174007',
      studentId: STUDENT_ID,
    }),
  };
  const assignment = {
    id: ASSIGNMENT_ID,
    title: 'File assignment',
    description: null,
    dueAt: null,
    moduleId: null,
    lessonId: null,
    allowResubmission: true,
    rubric: null,
    items: [
      {
        id: ITEM_ID,
        position: 1,
        type: ItemType.FILE_UPLOAD,
        prompt: 'Upload.',
        config: { maxFiles: 2, maxSizeMb: 1, allowedTypes: ['PDF'] },
        options: [],
      },
    ],
    submissions: [],
  } as unknown as StudentAssignmentDetailRecord;
  const assignments = {
    findStudentAssignmentById: vi.fn().mockResolvedValue(assignment),
  };
  const submissions = {
    findSubmissionId: vi.fn().mockResolvedValue(null),
    findStudentFile: vi.fn(),
    submit: vi.fn(),
  };
  const storage = new InMemoryStorageService();
  const cleanup = { enqueueObjects: vi.fn().mockResolvedValue(undefined) };

  return {
    auth,
    storage,
    cleanup,
    submissions,
    service: new StudentSubmissionsService(
      access as never,
      assignments as never,
      submissions as never,
      storage,
      cleanup as never,
    ),
  };
}
