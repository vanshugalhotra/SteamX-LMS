/**
 * Runs the shared status-change flow against real rows through the module repository, simulating a
 * concurrent change between the read and the compare-and-set write with a stale first read.
 */
import { ConflictException, INestApplication, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module.js';
import { API_ERROR } from '../../src/common/errors/api-errors.js';
import { changeContentStatus } from '../../src/curriculum/content-status.js';
import { CourseModulesRepository } from '../../src/curriculum/course-modules/course-modules.repository.js';
import { ContentStatus } from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { createTestCurriculumLesson } from '../support/factories/curriculum.js';

describe('changeContentStatus (database)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let modules: CourseModulesRepository;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    modules = app.get(CourseModulesRepository);
  });

  afterAll(async () => {
    await app.close();
  });

  /** A draft module in an ACTIVE course, with no lessons so the module row can be deleted. */
  async function createDraftModule(): Promise<{ courseId: string; moduleId: string }> {
    const { courseId, moduleId, lessonId } = await createTestCurriculumLesson(prisma);
    await prisma.lesson.delete({ where: { id: lessonId } });
    await prisma.course.update({ where: { id: courseId }, data: { status: ContentStatus.ACTIVE } });
    return { courseId, moduleId };
  }

  /** Returns `stale` on the first read, then the live row, as a racing request would see it. */
  function staleThenLive(moduleId: string, stale: Awaited<ReturnType<typeof modules.findById>>) {
    let reads = 0;
    return () => (reads++ === 0 ? Promise.resolve(stale) : modules.findById(moduleId));
  }

  function activate(moduleId: string, load: () => ReturnType<typeof modules.findById>) {
    return changeContentStatus({
      next: ContentStatus.ACTIVE,
      load,
      write: (current) => modules.updateStatus(moduleId, current, ContentStatus.ACTIVE),
      parentStatus: (module) => module.course.status,
    });
  }

  it('maps the parent trigger to PARENT_NOT_ACTIVE when the course is archived after the read', async () => {
    const { courseId, moduleId } = await createDraftModule();
    const stale = await modules.findById(moduleId);
    await prisma.course.update({
      where: { id: courseId },
      data: { status: ContentStatus.ARCHIVED },
    });

    const failure = await activate(moduleId, staleThenLive(moduleId, stale)).catch((e) => e);

    expect(failure).toBeInstanceOf(ConflictException);
    expect((failure as ConflictException).getResponse()).toEqual(API_ERROR.PARENT_NOT_ACTIVE);
    expect((await modules.findById(moduleId))?.status).toBe(ContentStatus.DRAFT);
  });

  it('returns the live row without reporting a change when a concurrent call already applied the status', async () => {
    const { moduleId } = await createDraftModule();
    const stale = await modules.findById(moduleId);
    await prisma.module.update({ where: { id: moduleId }, data: { status: ContentStatus.ACTIVE } });

    const result = await activate(moduleId, staleThenLive(moduleId, stale));

    expect(result.previous).toBeNull();
    expect(result.record.status).toBe(ContentStatus.ACTIVE);
  });

  it('returns 409 instead of overwriting when a concurrent call moved the row to another status', async () => {
    const { moduleId } = await createDraftModule();
    const stale = await modules.findById(moduleId);
    await prisma.module.update({
      where: { id: moduleId },
      data: { status: ContentStatus.ARCHIVED },
    });

    const failure = await activate(moduleId, staleThenLive(moduleId, stale)).catch((e) => e);

    expect(failure).toBeInstanceOf(ConflictException);
    expect((failure as ConflictException).getResponse()).toEqual(
      API_ERROR.INVALID_STATUS_TRANSITION,
    );
    expect((await modules.findById(moduleId))?.status).toBe(ContentStatus.ARCHIVED);
  });

  it('returns 404 when the row was deleted after the read', async () => {
    const { moduleId } = await createDraftModule();
    const stale = await modules.findById(moduleId);
    await prisma.module.delete({ where: { id: moduleId } });

    const failure = await activate(moduleId, staleThenLive(moduleId, stale)).catch((e) => e);

    expect(failure).toBeInstanceOf(NotFoundException);
  });
});
