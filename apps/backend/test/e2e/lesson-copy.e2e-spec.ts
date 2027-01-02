/**
 * Covers copying a lesson into a module: what is copied, what is not, and all-or-nothing writes.
 * Route access (401/403 and unknown lesson) lives in curriculum-access.e2e-spec.ts.
 */
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { vi } from 'vitest';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import type { Env } from '../../src/config/env.schema.js';
import { LessonContentRepository } from '../../src/curriculum/lesson-content/lesson-content.repository.js';
import {
  AssetType,
  BlockType,
  ContentStatus,
  LessonAudience,
} from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { createTestApp } from '../support/create-test-app.js';
import {
  createTestAssetWithReadyFile,
  createTestCurriculumLesson,
  makeImageBlock,
  makeRichTextBlock,
  makeTwoColumnBlock,
  type TestLessonBlock,
} from '../support/factories/curriculum.js';
import { createTwoSchoolFixture } from '../support/factories/fixtures.js';
import { loginAsCookie } from '../support/login.js';

describe('Copy lesson endpoint (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let origin: string;
  let adminCookie: string;

  beforeAll(async () => {
    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
    origin = app.get<ConfigService<Env, true>>(ConfigService).get('CORS_ORIGINS', {
      infer: true,
    })[0]!;
    const fixture = await createTwoSchoolFixture(prisma);
    adminCookie = await loginAsCookie(app, fixture.admin);
  });

  // The database is reset per file.
  afterAll(() => app?.close());

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function copyLesson(lessonId: string, body: object) {
    return request(app.getHttpServer())
      .post(`/api/v1/lessons/${lessonId}/copy`)
      .set('Origin', origin)
      .set('Cookie', adminCookie)
      .send(body);
  }

  async function putBlocks(lessonId: string, expectedVersion: number, blocks: TestLessonBlock[]) {
    await request(app.getHttpServer())
      .put(`/api/v1/lessons/${lessonId}/content`)
      .set('Origin', origin)
      .set('Cookie', adminCookie)
      .send({ expectedVersion, blocks })
      .expect(200);
  }

  async function getBlocks(lessonId: string): Promise<TestLessonBlock[]> {
    const response = await request(app.getHttpServer())
      .get(`/api/v1/lessons/${lessonId}/content`)
      .set('Cookie', adminCookie)
      .expect(200);
    return response.body.blocks as TestLessonBlock[];
  }

  function allIds(blocks: TestLessonBlock[]): string[] {
    return blocks.flatMap((block) => [
      block.id,
      ...(block.columns ?? []).flatMap((child) => (child ? [child.id] : [])),
    ]);
  }

  /** The blocks without their IDs, to compare a copy with its source. */
  function withoutIds(blocks: TestLessonBlock[]): unknown[] {
    return blocks.map(({ id: _id, columns, ...rest }) => ({
      ...rest,
      ...(columns && {
        columns: columns.map((child) => (child ? withoutIds([child])[0] : null)),
      }),
    }));
  }

  it('copies a published lesson into another course as a draft with its own blocks', async () => {
    const source = await createTestCurriculumLesson(prisma, {
      status: ContentStatus.ACTIVE,
      audience: LessonAudience.STUDENT,
      lessonTitle: 'Photosynthesis',
    });
    const target = await createTestCurriculumLesson(prisma);
    const { assetId } = await createTestAssetWithReadyFile(prisma, AssetType.IMAGE);
    const original = [
      makeRichTextBlock(),
      makeTwoColumnBlock([null, makeImageBlock(assetId)]),
      makeTwoColumnBlock([makeRichTextBlock(), makeImageBlock(assetId)]),
    ];
    await putBlocks(source.lessonId, 0, original);
    // The source still shows an archived file, so the copy must too.
    await prisma.asset.update({
      where: { id: assetId },
      data: { status: ContentStatus.ARCHIVED },
    });

    const { body } = await copyLesson(source.lessonId, { moduleId: target.moduleId }).expect(201);

    expect(body).toMatchObject({
      title: 'Photosynthesis',
      audience: LessonAudience.STUDENT,
      status: ContentStatus.DRAFT,
      moduleId: target.moduleId,
      courseId: target.courseId,
      position: 2,
    });
    const copied = await getBlocks(body.id as string);
    expect(withoutIds(copied)).toEqual(withoutIds(original));
    expect(new Set([...allIds(copied), ...allIds(original)]).size).toBe(12);

    // Editing the copy leaves the source alone.
    await putBlocks(body.id as string, 0, [makeRichTextBlock()]);
    expect(allIds(await getBlocks(source.lessonId))).toEqual(allIds(original));
  });

  it('gives parallel copies of an empty lesson into its own module separate positions', async () => {
    const { lessonId, moduleId } = await createTestCurriculumLesson(prisma);

    const responses = await Promise.all([
      copyLesson(lessonId, { moduleId }),
      copyLesson(lessonId, { moduleId }),
    ]);

    expect(responses.map(({ status }) => status)).toEqual([201, 201]);
    const positions = responses.map(({ body }) => body.position as number).sort((a, b) => a - b);
    expect(positions).toEqual([2, 3]);
  });

  it('leaves no lesson behind when a block cannot be saved', async () => {
    const { lessonId } = await createTestCurriculumLesson(prisma);
    const target = await createTestCurriculumLesson(prisma);
    const layoutId = randomUUID();
    const row = { content: {}, position: null, parentBlockId: null, columnIndex: null };
    // As if the asset was deleted after the source was read. The child fails last.
    vi.spyOn(app.get(LessonContentRepository), 'findSnapshot').mockResolvedValue({
      lessonVersion: {
        id: lessonId,
        title: 'Lesson',
        audience: LessonAudience.STUDENT,
        contentVersion: 1,
      },
      blocks: [
        { ...row, id: layoutId, type: BlockType.TWO_COLUMN, assetId: null, position: 1 },
        {
          ...row,
          id: randomUUID(),
          type: BlockType.IMAGE,
          assetId: randomUUID(),
          parentBlockId: layoutId,
          columnIndex: 0,
        },
      ],
    });

    const response = await copyLesson(lessonId, { moduleId: target.moduleId });

    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(await prisma.lesson.count({ where: { moduleId: target.moduleId } })).toBe(1);
  });

  it('returns 404 for an unknown module and 400 for a missing or malformed one', async () => {
    const { lessonId } = await createTestCurriculumLesson(prisma);

    const unknown = await copyLesson(lessonId, { moduleId: randomUUID() }).expect(404);
    expect(unknown.body.code).toBe('NOT_FOUND');
    await copyLesson(lessonId, {}).expect(400);
    await copyLesson(lessonId, { moduleId: 'nope' }).expect(400);
  });
});
