/** Creates courses, modules and lessons in every status, with lesson content checked by the API's own validator. */
import type { ContentStatus, LessonAudience } from '../../../src/generated/prisma/client.js';
import type { CourseThumbnailKey } from '../../../src/curriculum/courses/dto/course-thumbnail.dto.js';
import { flattenBlocks } from '../../../src/curriculum/lesson-content/tree/walk-blocks.js';
import { validateLessonContent } from '../../../src/curriculum/lesson-content/validation/validate-lesson-content.js';
import {
  calibrateContent,
  firstProgramContent,
  lineFollowerContent,
  shortContent,
} from './lesson-content.js';
import { seedId, type Tx } from './support.js';

export const COURSE = {
  robotics: seedId(401),
  design: seedId(402),
  math: seedId(403),
  advanced: seedId(404),
  drones: seedId(405),
  draft: seedId(406),
  archived: seedId(407),
} as const;

export const MODULE = {
  sensors: seedId(411),
  programming: seedId(412),
  competition: seedId(413),
  draft: seedId(414),
  archived: seedId(415),
  design: seedId(416),
  math: seedId(417),
  advanced: seedId(418),
  drones: seedId(419),
} as const;

export const LESSON = {
  lineFollower: seedId(421),
  teacherNotes: seedId(422),
  calibrate: seedId(423),
  /** ACTIVE while the seed releases it, then archived by archiveReleasedLesson. */
  reviewResults: seedId(424),
  draft: seedId(425),
  firstProgram: seedId(426),
  loops: seedId(427),
  challenge: seedId(428),
  competitionRules: seedId(429),
  draftModuleLesson: seedId(430),
  archivedModuleLesson: seedId(431),
  design: seedId(432),
  mathMeasure: seedId(433),
  mathRatios: seedId(434),
  advanced: seedId(435),
  drones: seedId(436),
} as const;

// The draft and archived courses have no thumbnail, to show the default one.
const COURSES: {
  id: string;
  title: string;
  description?: string;
  thumbnailKey?: CourseThumbnailKey;
  status: ContentStatus;
}[] = [
  {
    id: COURSE.robotics,
    title: 'Foundations of Robotics',
    description: 'Build, program, and test classroom robots.',
    thumbnailKey: 'robot',
    status: 'ACTIVE',
  },
  {
    id: COURSE.design,
    title: 'Robotics Design Studio',
    description: 'Sketch and prototype a robot from scratch.',
    thumbnailKey: 'palette',
    status: 'ACTIVE',
  },
  { id: COURSE.math, title: 'Robot Math and Measurement', thumbnailKey: 'bulb', status: 'ACTIVE' },
  { id: COURSE.advanced, title: 'Advanced Robotics', thumbnailKey: 'laptop', status: 'ACTIVE' },
  { id: COURSE.drones, title: 'Drone Flight Basics', thumbnailKey: 'rocket', status: 'ACTIVE' },
  { id: COURSE.draft, title: 'Underwater Robots (draft)', status: 'DRAFT' },
  { id: COURSE.archived, title: 'Simple Machines (archived)', status: 'ARCHIVED' },
];

type LessonSeed = {
  id: string;
  title: string;
  status?: ContentStatus;
  audience?: LessonAudience;
};
type ModuleSeed = {
  id: string;
  courseId: string;
  title: string;
  status?: ContentStatus;
  lessons: LessonSeed[];
};

// Positions follow array order. Status defaults to ACTIVE and audience to STUDENT.
const MODULES: ModuleSeed[] = [
  {
    id: MODULE.sensors,
    courseId: COURSE.robotics,
    title: 'Robot Design and Sensors',
    lessons: [
      { id: LESSON.lineFollower, title: 'Build a Line-Following Robot' },
      { id: LESSON.teacherNotes, title: 'Teacher Lab Notes', audience: 'TEACHER_ONLY' },
      { id: LESSON.calibrate, title: 'Calibrate the Robot Sensors' },
      { id: LESSON.reviewResults, title: 'Review the Sensor Results' },
      { id: LESSON.draft, title: 'Infrared Sensors (draft)', status: 'DRAFT' },
    ],
  },
  {
    id: MODULE.programming,
    courseId: COURSE.robotics,
    title: 'Programming Robots',
    lessons: [
      { id: LESSON.firstProgram, title: 'Your First Robot Program' },
      { id: LESSON.loops, title: 'Loops and Decisions' },
      { id: LESSON.challenge, title: 'Autonomous Challenge' },
    ],
  },
  {
    id: MODULE.competition,
    courseId: COURSE.robotics,
    title: 'Competition Day',
    lessons: [{ id: LESSON.competitionRules, title: 'Rules and Scoring' }],
  },
  {
    id: MODULE.draft,
    courseId: COURSE.robotics,
    title: 'Robot Teams (draft)',
    status: 'DRAFT',
    lessons: [{ id: LESSON.draftModuleLesson, title: 'Working as a Team', status: 'DRAFT' }],
  },
  {
    id: MODULE.archived,
    courseId: COURSE.robotics,
    title: 'Paper Robots (archived)',
    status: 'ARCHIVED',
    lessons: [{ id: LESSON.archivedModuleLesson, title: 'Fold a Robot', status: 'ARCHIVED' }],
  },
  {
    id: MODULE.design,
    courseId: COURSE.design,
    title: 'From Sketch to Prototype',
    lessons: [{ id: LESSON.design, title: 'Sketch Your Robot' }],
  },
  {
    id: MODULE.math,
    courseId: COURSE.math,
    title: 'Measuring Movement',
    lessons: [
      { id: LESSON.mathMeasure, title: 'Measure Wheel Distance' },
      { id: LESSON.mathRatios, title: 'Gear Ratios' },
    ],
  },
  {
    id: MODULE.advanced,
    courseId: COURSE.advanced,
    title: 'Computer Vision',
    lessons: [{ id: LESSON.advanced, title: 'How Robots See' }],
  },
  {
    id: MODULE.drones,
    courseId: COURSE.drones,
    title: 'First Flight',
    lessons: [{ id: LESSON.drones, title: 'Hover and Land' }],
  },
];

// "Gear Ratios" is left out on purpose: an ACTIVE lesson with no content.
const LESSON_CONTENT: Record<string, Record<string, unknown>[]> = {
  [LESSON.lineFollower]: lineFollowerContent,
  [LESSON.teacherNotes]: shortContent('Check motors, sensors and batteries before the lab.'),
  [LESSON.calibrate]: calibrateContent,
  [LESSON.reviewResults]: shortContent('Compare your readings with another team.'),
  [LESSON.draft]: shortContent('Infrared light is invisible to people. More to come.'),
  [LESSON.firstProgram]: firstProgramContent,
  [LESSON.loops]: shortContent('A loop repeats steps. A decision chooses between steps.'),
  [LESSON.challenge]: shortContent('Finish the course without touching the robot.'),
  [LESSON.competitionRules]: shortContent('Each team has three minutes and two attempts.'),
  [LESSON.archivedModuleLesson]: shortContent('Fold the paper along the dotted lines.'),
  [LESSON.design]: shortContent('Draw your robot from the front, the side and the top.'),
  [LESSON.mathMeasure]: shortContent('Distance = wheel circumference x number of turns.'),
  [LESSON.advanced]: shortContent('A camera turns light into a grid of numbers.'),
  [LESSON.drones]: shortContent('Hover at one metre for ten seconds, then land slowly.'),
};

export async function seedCurriculum(tx: Tx): Promise<void> {
  await tx.course.createMany({ data: COURSES });

  const positions = new Map<string, number>();
  await tx.module.createMany({
    data: MODULES.map(({ id, courseId, title, status = 'ACTIVE' }) => {
      const position = (positions.get(courseId) ?? 0) + 1;
      positions.set(courseId, position);
      return { id, courseId, title, status, position };
    }),
  });
  await tx.lesson.createMany({
    data: MODULES.flatMap((module) =>
      module.lessons.map(({ id, title, status = 'ACTIVE', audience = 'STUDENT' }, index) => ({
        id,
        moduleId: module.id,
        courseId: module.courseId,
        title,
        status,
        audience,
        position: index + 1,
        contentVersion: LESSON_CONTENT[id] ? 1 : 0,
      })),
    ),
  });

  for (const [lessonId, blocks] of Object.entries(LESSON_CONTENT)) {
    const result = validateLessonContent({ blocks });
    if (!result.ok) {
      throw new Error(`Seed content of lesson ${lessonId}: ${JSON.stringify(result.issues)}`);
    }
    const { topLevel, children } = flattenBlocks(result.blocks, lessonId);
    await tx.lessonBlock.createMany({ data: topLevel });
    await tx.lessonBlock.createMany({ data: children });
  }
}

/** A released lesson that is archived later must stay readable for students. */
export async function archiveReleasedLesson(tx: Tx): Promise<void> {
  await tx.lesson.update({ where: { id: LESSON.reviewResults }, data: { status: 'ARCHIVED' } });
}
