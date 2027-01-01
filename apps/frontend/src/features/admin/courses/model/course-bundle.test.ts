import { describe, expect, it } from 'vitest';
import type { AssignmentTemplateSummary } from '@/features/assignments/model/types';
import type { ContentStatus } from '@/lib/content-status';
import { buildCourseBundle } from './course-bundle';
import type { CourseOutline, CourseOutlineLesson } from './types';

function lesson(id: string, status: ContentStatus): CourseOutlineLesson {
  return {
    id,
    title: id,
    position: 1,
    status,
    audience: 'STUDENT',
    releaseCount: 0,
    blockCount: 1,
  };
}

function outline(
  status: ContentStatus,
  modules: [string, ContentStatus, CourseOutlineLesson[]][],
): CourseOutline {
  return {
    course: { id: 'course', title: 'Course', description: null, thumbnail: { key: null }, status },
    modules: modules.map(([id, moduleStatus, lessons], index) => ({
      id,
      title: id,
      position: index + 1,
      status: moduleStatus,
      lessons,
    })),
  };
}

function template(
  id: string,
  link: { moduleId?: string; lessonId?: string } = {},
  status: ContentStatus = 'ACTIVE',
): AssignmentTemplateSummary {
  return {
    id,
    courseId: 'course',
    moduleId: null,
    lessonId: null,
    title: id,
    status,
    itemCount: 1,
    itemTypes: ['TEXT'],
    hasRubric: false,
    allowResubmission: false,
    courseTitle: 'Course',
    moduleTitle: null,
    lessonTitle: null,
    createdAt: '2027-01-01T00:00:00.000Z',
    updatedAt: '2027-01-01T00:00:00.000Z',
    ...link,
  };
}

const ids = (items: { id: string }[]) => items.map(({ id }) => id);

describe('buildCourseBundle', () => {
  const published = outline('ACTIVE', [
    ['m1', 'ACTIVE', [lesson('l1', 'ACTIVE'), lesson('l2', 'DRAFT'), lesson('l3', 'ARCHIVED')]],
    ['m2', 'DRAFT', [lesson('l4', 'DRAFT')]],
    ['m3', 'ARCHIVED', [lesson('l5', 'ARCHIVED')]],
  ]);

  it('shows only published content of a published course', () => {
    const bundle = buildCourseBundle(published, [
      template('live'),
      template('draft', {}, 'DRAFT'),
      template('archived', {}, 'ARCHIVED'),
    ]);

    expect(ids(bundle.modules)).toEqual(['m1']);
    expect(ids(bundle.modules[0].lessons)).toEqual(['l1']);
    expect(ids(bundle.courseAssignments)).toEqual(['live']);
  });

  it('puts each assignment with the lesson, module or course it is linked to', () => {
    const bundle = buildCourseBundle(published, [
      template('on-lesson', { lessonId: 'l1' }),
      template('on-module', { moduleId: 'm1' }),
      template('on-course'),
    ]);

    expect(ids(bundle.modules[0].lessons[0].assignments)).toEqual(['on-lesson']);
    expect(ids(bundle.modules[0].assignments)).toEqual(['on-module']);
    expect(ids(bundle.courseAssignments)).toEqual(['on-course']);
    expect(bundle.detachedAssignments).toEqual([]);
  });

  it('keeps published assignments whose lesson or module is not published', () => {
    const bundle = buildCourseBundle(published, [
      template('on-draft-lesson', { lessonId: 'l2' }),
      template('on-archived-module', { moduleId: 'm3' }),
    ]);

    expect(ids(bundle.detachedAssignments)).toEqual(['on-draft-lesson', 'on-archived-module']);
  });

  it('shows the drafts of a draft course, without archived content', () => {
    const bundle = buildCourseBundle(
      outline('DRAFT', [
        ['m1', 'DRAFT', [lesson('l1', 'DRAFT'), lesson('l2', 'ARCHIVED')]],
        ['m2', 'ARCHIVED', []],
      ]),
      [template('draft', {}, 'DRAFT'), template('ready')],
    );

    expect(ids(bundle.modules)).toEqual(['m1']);
    expect(ids(bundle.modules[0].lessons)).toEqual(['l1']);
    expect(ids(bundle.courseAssignments)).toEqual(['draft', 'ready']);
  });

  it('shows the archived content of an archived course, without drafts', () => {
    const bundle = buildCourseBundle(
      outline('ARCHIVED', [
        ['m1', 'ARCHIVED', [lesson('l1', 'ARCHIVED'), lesson('l2', 'DRAFT')]],
        ['m2', 'DRAFT', []],
      ]),
      [template('live', { lessonId: 'l1' })],
    );

    expect(ids(bundle.modules)).toEqual(['m1']);
    expect(ids(bundle.modules[0].lessons)).toEqual(['l1']);
    expect(ids(bundle.modules[0].lessons[0].assignments)).toEqual(['live']);
  });
});
