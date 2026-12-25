/** Creates assignment templates, delivery assignments, and submissions in every grading state. */
import { randomUUID } from 'node:crypto';
import { DEFAULT_RUBRIC } from '../../../src/assignments/blueprint/constants.js';
import {
  AssignmentBlueprintSchema,
  type AssignmentBlueprint,
  type AssignmentBlueprintInput,
} from '../../../src/assignments/blueprint/blueprint.schema.js';
import { assertPublishableBlueprint } from '../../../src/assignments/blueprint/blueprint.validator.js';
import { Prisma } from '../../../src/generated/prisma/client.js';
import {
  levelToPercent,
  mcqPercent,
  rubricLevelsToPercent,
  type LevelCode,
} from '../../../src/grading/grade-scale.js';
import { COURSE, LESSON, MODULE } from './curriculum.js';
import { DELIVERY, DELIVERY_SCOPE } from './deliveries.js';
import { ADMIN, STUDENT, TEACHER } from './identity.js';
import { seedId, type SeedDates, type Tx } from './support.js';

type Anchor = { moduleId?: string; lessonId?: string };

const choice = (prompt: string, correct: string, ...wrong: string[]) => ({
  type: 'SINGLE_CHOICE' as const,
  prompt,
  options: [
    { text: correct, isCorrect: true },
    ...wrong.map((text) => ({ text, isCorrect: false })),
  ],
});
const textItem = (prompt: string, maxLength = 2_000) => ({
  type: 'TEXT' as const,
  prompt,
  config: { maxLength },
});
const fileItem = (prompt: string, allowedTypes: ('PDF' | 'IMAGE')[], maxFiles = 2) => ({
  type: 'FILE_UPLOAD' as const,
  prompt,
  config: { maxFiles, maxSizeMb: 10, allowedTypes },
});
const blueprint = (input: AssignmentBlueprintInput): AssignmentBlueprint =>
  AssignmentBlueprintSchema.parse(input);

const SENSOR_QUIZ = blueprint({
  rubric: null,
  items: [
    choice('What does a light sensor measure?', 'Brightness', 'Distance', 'Temperature'),
    choice('Which surface reflects the most light?', 'White paper', 'Black tape', 'Dark carpet'),
    choice('When should you calibrate?', 'Whenever the light changes', 'Never', 'Once a year'),
    choice('How many sensors does our line follower use?', 'Two', 'None', 'Ten'),
  ],
});
const DESIGN_JOURNAL = blueprint({
  allowResubmission: true,
  rubric: DEFAULT_RUBRIC.map(({ name }) => ({ name, description: `${name} shown in the journal` })),
  items: [
    textItem('Describe one problem you found and how you fixed it.'),
    fileItem('Upload a photo or PDF of your sketch.', ['PDF', 'IMAGE']),
  ],
});
const REFLECTION = blueprint({
  allowResubmission: true,
  rubric: null,
  items: [textItem('Explain what your sensor readings tell the robot.')],
});
const SAFETY_CHECK = blueprint({
  allowResubmission: true,
  rubric: null,
  items: [
    choice('What do you do before touching the wheels?', 'Switch the robot off', 'Run faster'),
    choice('Where do you test a new program first?', 'On the floor', 'On a table edge'),
  ],
});
const PHOTO_UPLOAD = blueprint({
  rubric: null,
  items: [fileItem('Upload one photo of your finished robot.', ['IMAGE'], 1)],
});

const TEMPLATE = {
  sensorQuiz: seedId(601),
  designJournal: seedId(602),
  reflection: seedId(603),
  draft: seedId(604),
  archived: seedId(605),
} as const;

async function seedTemplates(tx: Tx): Promise<void> {
  const base = { courseId: COURSE.robotics, createdById: ADMIN.main };
  await tx.assignmentTemplate.createMany({
    data: [
      {
        ...base,
        id: TEMPLATE.sensorQuiz,
        lessonId: LESSON.calibrate,
        title: 'Sensor Basics Quiz',
        description: 'Four quick questions about light sensors.',
        blueprint: SENSOR_QUIZ,
        status: 'ACTIVE',
      },
      {
        ...base,
        id: TEMPLATE.designJournal,
        moduleId: MODULE.sensors,
        title: 'Design Journal',
        blueprint: DESIGN_JOURNAL,
        status: 'ACTIVE',
      },
      {
        ...base,
        id: TEMPLATE.reflection,
        title: 'Program Reflection',
        description: 'Not copied to any delivery yet.',
        blueprint: REFLECTION,
        status: 'ACTIVE',
      },
      {
        ...base,
        id: TEMPLATE.draft,
        title: 'Motor Quiz (draft, no correct answer yet)',
        blueprint: blueprint({
          rubric: null,
          items: [
            {
              type: 'SINGLE_CHOICE',
              prompt: 'What makes a motor spin faster?',
              options: [
                { text: 'More power', isCorrect: false },
                { text: 'Longer wires', isCorrect: false },
              ],
            },
          ],
        }),
        status: 'DRAFT',
      },
      {
        ...base,
        id: TEMPLATE.archived,
        title: 'Old Parts Checklist (archived)',
        blueprint: REFLECTION,
        status: 'ARCHIVED',
      },
    ],
  });
}

type AssignmentSeed = Anchor & {
  id: string;
  deliveryId: string;
  createdById: string;
  title: string;
  description?: string;
  blueprint: AssignmentBlueprint;
  sourceTemplateId?: string;
  /** Days from now. Left out: DRAFT without a due date. */
  published?: { publishedDay: number; dueDay: number };
};

/** Items are frozen once published, so the assignment is written as DRAFT and published afterwards. */
async function createAssignment(tx: Tx, dates: SeedDates, seed: AssignmentSeed) {
  const { published, blueprint: content, ...columns } = seed;
  const assignment = await tx.assignment.create({
    data: {
      ...columns,
      ...DELIVERY_SCOPE[seed.deliveryId]!,
      allowResubmission: content.allowResubmission,
      rubric: content.rubric ?? Prisma.DbNull,
      createdAt: published ? dates.at(published.publishedDay) : undefined,
      items: {
        create: content.items.map((item, index) => ({
          position: index + 1,
          type: item.type,
          prompt: item.prompt,
          config: item.config ?? Prisma.DbNull,
          options: {
            create: (item.options ?? []).map((option, optionIndex) => ({
              ...option,
              position: optionIndex + 1,
            })),
          },
        })),
      },
    },
    include: {
      items: {
        orderBy: { position: 'asc' },
        include: { options: { orderBy: { position: 'asc' } } },
      },
    },
  });
  if (published) {
    assertPublishableBlueprint(content);
    await tx.assignment.update({
      where: { id: seed.id },
      data: {
        status: 'PUBLISHED',
        publishedAt: dates.at(published.publishedDay),
        dueAt: dates.at(published.dueDay),
      },
    });
  }
  return assignment;
}

type SeededAssignment = Awaited<ReturnType<typeof createAssignment>>;

type SubmissionSeed = {
  assignment: SeededAssignment;
  studentId: string;
  submittedDay: number;
  /** One entry per item: the option index for a choice, the text, or the uploaded filename. */
  answers: (number | string)[];
  grade?: {
    gradedById: string;
    gradedDay: number;
    level?: LevelCode;
    rubricLevels?: LevelCode[];
    feedback?: string;
  };
};

/** Same steps as the submit flow; multiple choice is graded at once from the correctness the DB computed. */
async function createSubmission(tx: Tx, dates: SeedDates, seed: SubmissionSeed): Promise<void> {
  const { assignment, studentId, answers, grade } = seed;
  const submissionId = randomUUID();
  const { schoolId } = DELIVERY_SCOPE[assignment.deliveryId]!;
  const base = { schoolId, submissionId, assignmentId: assignment.id };

  await tx.submission.create({
    data: {
      id: submissionId,
      schoolId,
      assignmentId: assignment.id,
      deliveryId: assignment.deliveryId,
      studentId,
    },
  });
  for (const [index, item] of assignment.items.entries()) {
    const answer = answers[index];
    if (item.type === 'FILE_UPLOAD') {
      await tx.submissionFile.create({
        data: {
          ...base,
          itemId: item.id,
          storageKey: `submissions/${schoolId}/${submissionId}/${item.id}/${randomUUID()}.png`,
          filename: String(answer),
          mimeType: 'image/png',
          sizeBytes: 48_000n,
        },
      });
    } else if (item.type === 'SINGLE_CHOICE') {
      const option = item.options[Number(answer)];
      if (!option) {
        throw new Error(`"${assignment.title}": question ${index + 1} has no option ${answer}.`);
      }
      await tx.submissionAnswer.create({
        data: { ...base, itemId: item.id, selectedOptionId: option.id },
      });
    } else {
      await tx.submissionAnswer.create({
        data: { ...base, itemId: item.id, answerText: String(answer) },
      });
    }
  }

  await tx.$executeRaw`
    UPDATE submissions SET submitted_at = ${dates.at(seed.submittedDay)}
    WHERE id = ${submissionId}::uuid
  `;

  if (assignment.items.every((item) => item.type === 'SINGLE_CHOICE')) {
    const correct = await tx.submissionAnswer.count({ where: { submissionId, isCorrect: true } });
    await tx.submission.update({
      where: { id: submissionId },
      data: {
        status: 'GRADED',
        gradePercent: mcqPercent(correct, assignment.items.length),
        gradedAt: dates.at(seed.submittedDay),
      },
    });
  } else if (grade) {
    await tx.submission.update({
      where: { id: submissionId },
      data: {
        status: 'GRADED',
        gradePercent: grade.rubricLevels
          ? rubricLevelsToPercent(grade.rubricLevels)
          : levelToPercent(grade.level!),
        rubricLevels: grade.rubricLevels,
        overallFeedback: grade.feedback,
        gradedById: grade.gradedById,
        gradedAt: dates.at(grade.gradedDay),
      },
    });
  }
}

/** Grade 5 Blue at NORTH: the delivery where a teacher and a student can see every assignment state. */
async function seedNorthBlue(tx: Tx, dates: SeedDates): Promise<void> {
  const create = (seed: Omit<AssignmentSeed, 'deliveryId' | 'createdById'>) =>
    createAssignment(tx, dates, {
      ...seed,
      deliveryId: DELIVERY.northBlue,
      createdById: TEACHER.ava,
    });
  const submit = (seed: SubmissionSeed) => createSubmission(tx, dates, seed);

  const quiz = await create({
    id: seedId(621),
    title: 'Sensor Basics Quiz',
    description: 'Four quick questions about light sensors.',
    lessonId: LESSON.calibrate,
    blueprint: SENSOR_QUIZ,
    sourceTemplateId: TEMPLATE.sensorQuiz,
    published: { publishedDay: -20, dueDay: -8 },
  });
  await submit({
    assignment: quiz,
    studentId: STUDENT.alex,
    submittedDay: -10,
    answers: [0, 0, 0, 0],
  });
  await submit({
    assignment: quiz,
    studentId: STUDENT.casey,
    submittedDay: -7,
    answers: [0, 1, 0, 2],
  });

  const journal = await create({
    id: seedId(622),
    title: 'Design Journal',
    moduleId: MODULE.sensors,
    blueprint: DESIGN_JOURNAL,
    sourceTemplateId: TEMPLATE.designJournal,
    published: { publishedDay: -25, dueDay: -5 },
  });
  await submit({
    assignment: journal,
    studentId: STUDENT.alex,
    submittedDay: -6,
    answers: ['The left wheel slipped, so I added a rubber band.', 'alex-sketch.png'],
    grade: {
      gradedById: TEACHER.ava,
      gradedDay: -3,
      rubricLevels: ['4', '4-', '3+', '4'],
      feedback: 'Clear problem and a smart fix. Next time, label every part of the sketch.',
    },
  });
  await submit({
    assignment: journal,
    studentId: STUDENT.casey,
    submittedDay: -4,
    answers: ['The robot was too heavy.', 'casey-sketch.png'],
  });
  await submit({
    assignment: journal,
    studentId: STUDENT.drew,
    submittedDay: -12,
    answers: ['The battery fell out, so I taped it.', 'drew-sketch.png'],
    grade: { gradedById: TEACHER.ava, gradedDay: -10, rubricLevels: ['3', '3', '2+', '3-'] },
  });
  await submit({
    assignment: journal,
    studentId: STUDENT.sam,
    submittedDay: -9,
    answers: ['The sensor was loose.', 'sam-sketch.png'],
  });

  const readings = await create({
    id: seedId(623),
    title: 'Explain Your Sensor Readings',
    lessonId: LESSON.lineFollower,
    blueprint: REFLECTION,
    published: { publishedDay: -6, dueDay: 2 },
  });
  await submit({
    assignment: readings,
    studentId: STUDENT.alex,
    submittedDay: -1,
    answers: ['A low number means the sensor is over the black line, so the robot turns.'],
  });
  await submit({
    assignment: readings,
    studentId: STUDENT.casey,
    submittedDay: -2,
    answers: ['The number changes.'],
    grade: {
      gradedById: TEACHER.ava,
      gradedDay: -1,
      level: '2',
      feedback: 'Good start. Say what the robot does when the number changes, then resubmit.',
    },
  });

  const safety = await create({
    id: seedId(624),
    title: 'Robot Safety Check',
    blueprint: SAFETY_CHECK,
    published: { publishedDay: -3, dueDay: 4 },
  });
  await submit({ assignment: safety, studentId: STUDENT.alex, submittedDay: -1, answers: [0, 1] });

  await create({
    id: seedId(625),
    title: 'Upload Your Robot Photo',
    blueprint: PHOTO_UPLOAD,
    published: { publishedDay: -1, dueDay: 12 },
  });
  await create({
    id: seedId(626),
    title: 'Autonomous Challenge Plan',
    description: 'Published, but students cannot see it until its lesson is released.',
    lessonId: LESSON.challenge,
    blueprint: REFLECTION,
    published: { publishedDay: -1, dueDay: 6 },
  });
  await create({ id: seedId(627), title: 'Loops Practice (draft)', blueprint: REFLECTION });

  const unpublished = await create({
    id: seedId(628),
    title: 'Team Names (unpublished)',
    blueprint: REFLECTION,
    published: { publishedDay: -14, dueDay: 8 },
  });
  await submit({
    assignment: unpublished,
    studentId: STUDENT.alex,
    submittedDay: -11,
    answers: ['The Line Hunters'],
  });
  await tx.assignment.update({
    where: { id: unpublished.id },
    data: { status: 'UNPUBLISHED' },
  });
}

/** Smaller sets: a second NORTH teacher, a finished year, an expired course, another school, a closed school. */
async function seedOtherDeliveries(tx: Tx, dates: SeedDates): Promise<void> {
  await createAssignment(tx, dates, {
    id: seedId(631),
    deliveryId: DELIVERY.northGrade6,
    createdById: TEACHER.theo,
    title: 'Sensor Basics Quiz',
    lessonId: LESSON.calibrate,
    blueprint: SENSOR_QUIZ,
    sourceTemplateId: TEMPLATE.sensorQuiz,
    published: { publishedDay: -2, dueDay: 6 },
  });

  const lastYear = await createAssignment(tx, dates, {
    id: seedId(632),
    deliveryId: DELIVERY.northLastYear,
    createdById: TEACHER.ava,
    title: 'Final Reflection',
    blueprint: REFLECTION,
    published: { publishedDay: -48, dueDay: -43 },
  });
  await createSubmission(tx, dates, {
    assignment: lastYear,
    studentId: STUDENT.drew,
    submittedDay: -44,
    answers: ['I learned to test one change at a time.'],
    grade: { gradedById: TEACHER.ava, gradedDay: -43, level: '4', feedback: 'Well done!' },
  });

  const drones = await createAssignment(tx, dates, {
    id: seedId(633),
    deliveryId: DELIVERY.northDrones,
    createdById: TEACHER.ava,
    title: 'Flight Log',
    lessonId: LESSON.drones,
    blueprint: REFLECTION,
    published: { publishedDay: -65, dueDay: -30 },
  });
  await createSubmission(tx, dates, {
    assignment: drones,
    studentId: STUDENT.alex,
    submittedDay: -40,
    answers: ['We hovered for twelve seconds.'],
    grade: { gradedById: TEACHER.ava, gradedDay: -35, level: '3+' },
  });
  await createSubmission(tx, dates, {
    assignment: drones,
    studentId: STUDENT.casey,
    submittedDay: -31,
    answers: ['Our drone drifted left.'],
  });

  const south = await createAssignment(tx, dates, {
    id: seedId(634),
    deliveryId: DELIVERY.southRobotics,
    createdById: TEACHER.liam,
    title: 'Design Journal',
    moduleId: MODULE.sensors,
    blueprint: DESIGN_JOURNAL,
    sourceTemplateId: TEMPLATE.designJournal,
    published: { publishedDay: -10, dueDay: 3 },
  });
  await createSubmission(tx, dates, {
    assignment: south,
    studentId: STUDENT.taylor,
    submittedDay: -3,
    answers: ['The wheels were uneven, so I swapped one.', 'taylor-sketch.png'],
    grade: { gradedById: TEACHER.liam, gradedDay: -2, rubricLevels: ['4+', '4', '4', '3+'] },
  });
  await createSubmission(tx, dates, {
    assignment: south,
    studentId: STUDENT.cameron,
    submittedDay: -1,
    answers: ['The cable was too short.', 'cameron-sketch.png'],
  });

  const west = await createAssignment(tx, dates, {
    id: seedId(635),
    deliveryId: DELIVERY.westRobotics,
    createdById: TEACHER.wendy,
    title: 'Program Reflection',
    blueprint: REFLECTION,
    sourceTemplateId: TEMPLATE.reflection,
    published: { publishedDay: -30, dueDay: -20 },
  });
  await createSubmission(tx, dates, {
    assignment: west,
    studentId: STUDENT.winter,
    submittedDay: -22,
    answers: ['The robot stopped at the wall.'],
  });
}

/**
 * The resubmit trigger sets submitted_at to now(), which would make all work for a past due date late.
 * It is switched off only for this step; the insert trigger still checks every submission. A failure
 * rolls the switch back with the rest of the seed transaction.
 */
export async function seedAssignments(tx: Tx, dates: SeedDates): Promise<void> {
  await seedTemplates(tx);
  await tx.$executeRaw`ALTER TABLE submissions DISABLE TRIGGER trg_submissions_validate_resubmit`;
  await seedNorthBlue(tx, dates);
  await seedOtherDeliveries(tx, dates);
  await tx.$executeRaw`ALTER TABLE submissions ENABLE TRIGGER trg_submissions_validate_resubmit`;
}
