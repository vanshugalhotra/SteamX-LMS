/**
 * Template authoring is platform-only inside the service, not just at the route. Route tests cannot
 * catch a removed service check because the guard answers 403 first. Reads follow templateVisibility.
 */
import { ForbiddenException, INestApplication, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { ContentStatus, UserType } from '../../src/generated/prisma/client.js';
import type { AuthContext } from '../../src/auth/types/auth-context.js';
import { AppModule } from '../../src/app.module.js';
import { AssignmentTemplatesService } from '../../src/assignments/assignment-templates/assignment-templates.service.js';

describe('Assignment template service permissions (database)', () => {
  let app: INestApplication;
  let templates: AssignmentTemplatesService;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    templates = app.get(AssignmentTemplatesService);
  });

  afterAll(async () => {
    await app.close();
  });

  const teacher: AuthContext = {
    userId: randomUUID(),
    steamxId: 'TST-TEMPLATE',
    name: 'Template teacher',
    roleKey: 'teacher',
    userType: UserType.SCHOOL_STAFF,
    schoolId: randomUUID(),
    mustChangePassword: false,
  };
  const id = randomUUID();

  it.each([
    ['create', () => templates.create(teacher, { courseId: randomUUID(), title: 'Nope' })],
    ['update', () => templates.update(teacher, id, { title: 'Nope' })],
    ['updateStatus', () => templates.updateStatus(teacher, id, ContentStatus.ACTIVE)],
    ['delete', () => templates.delete(teacher, id)],
  ])('rejects a teacher on %s with 403 before any lookup', async (_name, call) => {
    await expect(call()).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('answers a teacher detail read outside templateVisibility with 404', async () => {
    await expect(templates.findById(teacher, id)).rejects.toBeInstanceOf(NotFoundException);
  });
});
