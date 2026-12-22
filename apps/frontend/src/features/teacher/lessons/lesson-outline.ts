import type {
  ReleaseLesson,
  ReleaseModule,
  ReleaseOutlineResponse,
} from '@/features/deliveries/model/types';

export interface TeacherOutlineLesson extends ReleaseLesson {
  moduleId: string;
  modulePosition: number;
}

export interface TeacherLessonOutline {
  modules: ReleaseModule[];
  lessons: TeacherOutlineLesson[];
}

/** Drops empty modules and flattens lessons in module → lesson order. */
export function toTeacherLessonOutline(outline: ReleaseOutlineResponse): TeacherLessonOutline {
  const modules = outline.modules
    .filter((module) => module.lessons.length > 0)
    .sort((a, b) => a.position - b.position)
    .map((module) => ({
      ...module,
      lessons: [...module.lessons].sort((a, b) => a.position - b.position),
    }));
  const lessons = modules.flatMap((module) =>
    module.lessons.map((lesson) => ({
      ...lesson,
      moduleId: module.id,
      modulePosition: module.position,
    })),
  );
  return { modules, lessons };
}
