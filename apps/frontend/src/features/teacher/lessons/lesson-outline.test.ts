import { describe, expect, it } from 'vitest';
import type { ReleaseLesson, ReleaseModule } from '@/features/deliveries/model/types';
import { toTeacherLessonOutline } from './lesson-outline';

const lesson = (
  id: string,
  position: number,
  over: Partial<ReleaseLesson> = {},
): ReleaseLesson => ({
  id,
  title: id,
  position,
  audience: 'STUDENT',
  released: false,
  releasedAt: null,
  releasable: true,
  taughtAt: null,
  ...over,
});
const mod = (id: string, position: number, lessons: ReleaseLesson[]): ReleaseModule => ({
  id,
  title: id,
  position,
  releaseState: 'NONE',
  releasedCount: 0,
  releasableLessonCount: lessons.length,
  taughtCount: 0,
  lessons,
});

describe('toTeacherLessonOutline', () => {
  it('skips empty modules and flattens in module then lesson order', () => {
    const result = toTeacherLessonOutline({
      modules: [
        mod('m2', 2, [lesson('l3', 1), lesson('l4', 2)]),
        mod('empty', 3, []),
        mod('m1', 1, [lesson('l2', 2), lesson('l1', 1, { audience: 'TEACHER_ONLY' })]),
      ],
    });
    expect(result.modules.map((m) => m.id)).toEqual(['m1', 'm2']);
    expect(result.lessons.map((l) => l.id)).toEqual(['l1', 'l2', 'l3', 'l4']);
    expect(result.lessons[0]).toMatchObject({ moduleId: 'm1', modulePosition: 1 });
  });

  it('keeps unreleased and teacher-only lessons', () => {
    const result = toTeacherLessonOutline({
      modules: [mod('m1', 1, [lesson('a', 1), lesson('b', 2, { audience: 'TEACHER_ONLY' })])],
    });
    expect(result.lessons).toHaveLength(2);
  });
});
