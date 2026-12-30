import { describe, expect, it } from 'vitest';
import type { StudentCourseRow } from '../dashboard.types.js';
import { StudentCourseState } from '../dto/student-course-response.dto.js';
import { feedbackPreview, toStudentCourseResponse } from './student-dashboard.mapper.js';

function courseRow(overrides: Partial<StudentCourseRow> = {}): StudentCourseRow {
  return {
    deliveryId: 'delivery-id',
    deliveryLabel: 'Group A',
    courseId: 'course-id',
    courseTitle: 'Course',
    thumbnailKey: 'robot',
    hasAccess: true,
    completedLessons: 1n,
    releasedLessons: 3n,
    nextLessonId: 'lesson-id',
    nextModuleId: 'module-id',
    nextLessonTitle: 'Next lesson',
    nextModuleTitle: 'Module',
    assignmentsToDo: 0n,
    nextDueAt: null,
    ...overrides,
  };
}

describe('toStudentCourseResponse', () => {
  it.each([
    ['ACCESS_ENDED', { hasAccess: false }, StudentCourseState.ACCESS_ENDED, 0],
    [
      'NOTHING_RELEASED',
      { releasedLessons: 0n, completedLessons: 0n },
      StudentCourseState.NOTHING_RELEASED,
      0,
    ],
    ['UP_TO_DATE', { completedLessons: 3n }, StudentCourseState.UP_TO_DATE, 100],
    ['IN_PROGRESS', {}, StudentCourseState.IN_PROGRESS, 33],
  ])('derives %s from access and lesson counts', (_name, overrides, state, progressPercent) => {
    expect(toStudentCourseResponse(courseRow(overrides))).toMatchObject({ state, progressPercent });
  });

  it('hides progress and the next lesson once course access has ended', () => {
    expect(toStudentCourseResponse(courseRow({ hasAccess: false }))).toMatchObject({
      completedLessons: 0,
      releasedLessons: 0,
      progressPercent: 0,
      nextLesson: null,
    });
  });

  it('never rounds an incomplete course up to 100 percent', () => {
    const card = toStudentCourseResponse(
      courseRow({ completedLessons: 199n, releasedLessons: 200n }),
    );

    expect(card).toMatchObject({ state: StudentCourseState.IN_PROGRESS, progressPercent: 99 });
  });

  it('offers the next lesson only while the course is in progress', () => {
    expect(toStudentCourseResponse(courseRow()).nextLesson).toEqual({
      lessonId: 'lesson-id',
      moduleId: 'module-id',
      title: 'Next lesson',
      moduleTitle: 'Module',
    });
    expect(toStudentCourseResponse(courseRow({ completedLessons: 3n })).nextLesson).toBeNull();
  });
});

describe('feedbackPreview', () => {
  it.each([
    ['missing feedback', null, null],
    ['blank feedback', ' \t\n ', null],
    ['feedback at the limit', ` ${'a'.repeat(120)} `, 'a'.repeat(120)],
    ['feedback over the limit', 'b'.repeat(121), `${'b'.repeat(120)}…`],
    ['a cut that ends on spaces', `${'c'.repeat(119)}  d`, `${'c'.repeat(119)}…`],
  ])('returns a trimmed preview for %s', (_name, feedback, preview) => {
    expect(feedbackPreview(feedback)).toBe(preview);
  });
});
