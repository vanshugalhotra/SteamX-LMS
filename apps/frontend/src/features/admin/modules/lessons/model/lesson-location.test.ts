import { expect, it } from 'vitest';
import type { CourseOutline, CourseOutlineLesson } from '@/features/admin/courses/model/types';
import { locateLesson } from './lesson-location';

const lesson = (id: string, position: number): CourseOutlineLesson => ({
  id,
  title: id,
  position,
  status: 'ACTIVE',
  audience: 'STUDENT',
  releaseCount: 0,
  blockCount: 1,
});

const outline: CourseOutline = {
  course: { id: 'course', title: 'Robotics', description: null, status: 'ACTIVE' },
  modules: [
    // Position 2 was deleted, so positions have a gap.
    {
      id: 'm1',
      title: 'One',
      position: 1,
      status: 'ACTIVE',
      lessons: [lesson('a', 1), lesson('b', 3)],
    },
    { id: 'm2', title: 'Empty', position: 2, status: 'ACTIVE', lessons: [] },
    { id: 'm3', title: 'Three', position: 5, status: 'ACTIVE', lessons: [lesson('c', 1)] },
  ],
};

it('numbers by place in the list and finds neighbours across modules', () => {
  expect(locateLesson(outline, 'b')).toMatchObject({
    courseTitle: 'Robotics',
    moduleNumber: 1,
    lessonNumber: 2,
    previous: { id: 'a' },
    next: { id: 'c' },
  });
  expect(locateLesson(outline, 'c')).toMatchObject({ moduleNumber: 3, lessonNumber: 1 });
});

it('has no neighbour before the first or after the last lesson', () => {
  expect(locateLesson(outline, 'a')?.previous).toBeUndefined();
  expect(locateLesson(outline, 'c')?.next).toBeUndefined();
});

it('returns nothing for a missing lesson or outline', () => {
  expect(locateLesson(outline, 'x')).toBeUndefined();
  expect(locateLesson(undefined, 'a')).toBeUndefined();
});
