/** Creates subscriptions, deliveries, teacher assignments, enrollments, lesson releases and completions. */
import { COURSE, LESSON } from './curriculum.js';
import { ADMIN, SCHOOL, STUDENT, TEACHER } from './identity.js';
import { seedId, type SeedDates, type Tx } from './support.js';

// Current while the seed fills their deliveries; closeDeliveries then ends them yesterday.
const EXPIRING_SUBSCRIPTION = { northDrones: seedId(505), westRobotics: seedId(511) } as const;

export const DELIVERY = {
  northBlue: seedId(521),
  northGrade6: seedId(522),
  northGreen: seedId(523),
  northLastYear: seedId(524),
  northDesign: seedId(525),
  northDrones: seedId(526),
  southRobotics: seedId(527),
  southMath: seedId(528),
  westRobotics: seedId(529),
} as const;

/** School and course of each delivery; child rows repeat both for their composite foreign keys. */
export const DELIVERY_SCOPE: Record<string, { schoolId: string; courseId: string }> = {
  [DELIVERY.northBlue]: { schoolId: SCHOOL.north, courseId: COURSE.robotics },
  [DELIVERY.northGrade6]: { schoolId: SCHOOL.north, courseId: COURSE.robotics },
  [DELIVERY.northGreen]: { schoolId: SCHOOL.north, courseId: COURSE.robotics },
  [DELIVERY.northLastYear]: { schoolId: SCHOOL.north, courseId: COURSE.robotics },
  [DELIVERY.northDesign]: { schoolId: SCHOOL.north, courseId: COURSE.design },
  [DELIVERY.northDrones]: { schoolId: SCHOOL.north, courseId: COURSE.drones },
  [DELIVERY.southRobotics]: { schoolId: SCHOOL.south, courseId: COURSE.robotics },
  [DELIVERY.southMath]: { schoolId: SCHOOL.south, courseId: COURSE.math },
  [DELIVERY.westRobotics]: { schoolId: SCHOOL.west, courseId: COURSE.robotics },
};

/** Terms are [start, end] in days from today. */
async function seedSubscriptions(tx: Tx, dates: SeedDates): Promise<void> {
  const term = (
    id: string,
    schoolId: string,
    courseId: string,
    [start, end]: [number, number],
    maxDeliveries: number,
  ) => ({
    id,
    schoolId,
    courseId,
    startDate: dates.day(start),
    endDate: dates.day(end),
    maxDeliveries,
  });

  await tx.subscription.createMany({
    data: [
      term(seedId(501), SCHOOL.north, COURSE.robotics, [-60, 120], 5),
      // Ends soon and has no free delivery slot.
      term(seedId(502), SCHOOL.north, COURSE.design, [-30, 10], 1),
      term(seedId(503), SCHOOL.north, COURSE.advanced, [30, 120], 2),
      term(EXPIRING_SUBSCRIPTION.northDrones, SCHOOL.north, COURSE.drones, [-90, 0], 1),
      term(seedId(506), SCHOOL.south, COURSE.robotics, [-20, 90], 2),
      // Three terms back to back: expired, current, and the renewal.
      term(seedId(507), SCHOOL.south, COURSE.math, [-120, -31], 1),
      term(seedId(508), SCHOOL.south, COURSE.math, [-30, 5], 2),
      term(seedId(509), SCHOOL.south, COURSE.math, [6, 120], 2),
      // Never set up: no delivery exists.
      term(seedId(510), SCHOOL.south, COURSE.design, [-20, 90], 1),
      term(EXPIRING_SUBSCRIPTION.westRobotics, SCHOOL.west, COURSE.robotics, [-60, 0], 1),
    ],
  });
}

async function seedTeacherAssignments(tx: Tx, dates: SeedDates): Promise<void> {
  const assigned = (deliveryId: string, teacherId: string, from: number, until?: number) => ({
    schoolId: DELIVERY_SCOPE[deliveryId]!.schoolId,
    deliveryId,
    teacherId,
    assignedAt: dates.at(from),
    assignedById: ADMIN.main,
    ...(until === undefined ? {} : { removedAt: dates.at(until), removedById: ADMIN.main }),
  });

  await tx.deliveryTeacher.createMany({
    data: [
      // Ava left and came back: one ended stint and one active stint.
      assigned(DELIVERY.northBlue, TEACHER.ava, -45, -40),
      assigned(DELIVERY.northBlue, TEACHER.ava, -38),
      assigned(DELIVERY.northBlue, TEACHER.theo, -45, -20),
      assigned(DELIVERY.northGrade6, TEACHER.theo, -45),
      assigned(DELIVERY.northGreen, TEACHER.noor, -45),
      assigned(DELIVERY.northLastYear, TEACHER.ava, -50),
      assigned(DELIVERY.northDesign, TEACHER.ava, -25),
      assigned(DELIVERY.northDrones, TEACHER.ava, -80),
      assigned(DELIVERY.southRobotics, TEACHER.liam, -18),
      assigned(DELIVERY.southMath, TEACHER.liam, -28),
      assigned(DELIVERY.westRobotics, TEACHER.wendy, -45),
    ],
  });
}

async function seedEnrollments(tx: Tx, dates: SeedDates): Promise<void> {
  const enrolled = (deliveryId: string, enrolledDay: number, studentIds: string[]) =>
    studentIds.map((studentId) => ({
      schoolId: DELIVERY_SCOPE[deliveryId]!.schoolId,
      deliveryId,
      studentId,
      enrolledAt: dates.at(enrolledDay),
      enrolledById: ADMIN.main,
    }));

  await tx.deliveryEnrollment.createMany({
    data: [
      ...enrolled(DELIVERY.northBlue, -40, [
        STUDENT.alex,
        STUDENT.riley,
        STUDENT.casey,
        STUDENT.drew,
        STUDENT.sam,
      ]),
      ...enrolled(DELIVERY.northBlue, -1, [STUDENT.jordan]),
      ...enrolled(DELIVERY.northGrade6, -40, [STUDENT.drew]),
      ...enrolled(DELIVERY.northLastYear, -50, [STUDENT.drew]),
      ...enrolled(DELIVERY.northDesign, -20, [STUDENT.alex]),
      ...enrolled(DELIVERY.northDrones, -75, [STUDENT.alex, STUDENT.casey]),
      ...enrolled(DELIVERY.southRobotics, -15, [STUDENT.taylor, STUDENT.cameron]),
      ...enrolled(DELIVERY.southMath, -25, [STUDENT.taylor]),
      ...enrolled(DELIVERY.westRobotics, -40, [STUDENT.winter]),
    ],
  });
}

async function seedReleasesAndCompletions(tx: Tx, dates: SeedDates): Promise<void> {
  const released = (
    deliveryId: string,
    releasedById: string,
    releasedDay: number,
    lessonIds: string[],
  ) =>
    lessonIds.map((lessonId) => ({
      ...DELIVERY_SCOPE[deliveryId]!,
      deliveryId,
      lessonId,
      releasedById,
      releasedAt: dates.at(releasedDay),
    }));
  // Lessons are completed in the given order, ending on lastDay.
  const completed = (deliveryId: string, studentId: string, lastDay: number, lessonIds: string[]) =>
    lessonIds.map((lessonId, index) => ({
      ...DELIVERY_SCOPE[deliveryId]!,
      deliveryId,
      studentId,
      lessonId,
      completedAt: dates.at(lastDay - (lessonIds.length - 1 - index)),
    }));

  const sensorLessons = [LESSON.lineFollower, LESSON.calibrate, LESSON.reviewResults];
  await tx.deliveryLessonRelease.createMany({
    data: [
      // "Autonomous Challenge" and the whole "Competition Day" module stay unreleased.
      ...released(DELIVERY.northBlue, TEACHER.ava, -35, sensorLessons),
      ...released(DELIVERY.northBlue, TEACHER.ava, -15, [LESSON.firstProgram, LESSON.loops]),
      ...released(DELIVERY.northGrade6, TEACHER.theo, -30, [LESSON.lineFollower, LESSON.calibrate]),
      ...released(DELIVERY.northLastYear, TEACHER.ava, -48, sensorLessons),
      ...released(DELIVERY.northDrones, TEACHER.ava, -70, [LESSON.drones]),
      ...released(DELIVERY.southRobotics, TEACHER.liam, -14, [
        LESSON.lineFollower,
        LESSON.calibrate,
      ]),
      ...released(DELIVERY.southMath, TEACHER.liam, -24, [LESSON.mathMeasure, LESSON.mathRatios]),
      ...released(DELIVERY.westRobotics, TEACHER.wendy, -35, [LESSON.lineFollower]),
    ],
  });
  await tx.lessonCompletion.createMany({
    data: [
      ...completed(DELIVERY.northBlue, STUDENT.alex, -2, [...sensorLessons, LESSON.firstProgram]),
      ...completed(DELIVERY.northBlue, STUDENT.casey, -9, [LESSON.lineFollower, LESSON.calibrate]),
      // Everything released is done, so Theo is nudged to release more.
      ...completed(DELIVERY.northGrade6, STUDENT.drew, -3, [LESSON.lineFollower, LESSON.calibrate]),
      ...completed(DELIVERY.northLastYear, STUDENT.drew, -44, sensorLessons),
      ...completed(DELIVERY.northDrones, STUDENT.alex, -60, [LESSON.drones]),
      ...completed(DELIVERY.southRobotics, STUDENT.taylor, -4, [LESSON.lineFollower]),
      ...completed(DELIVERY.southMath, STUDENT.taylor, -20, [LESSON.mathMeasure]),
      ...completed(DELIVERY.westRobotics, STUDENT.winter, -30, [LESSON.lineFollower]),
    ],
  });
}

/** Everything starts open, because the DB only accepts learning data for active, subscribed deliveries. */
export async function seedDeliveries(tx: Tx, dates: SeedDates): Promise<void> {
  await seedSubscriptions(tx, dates);

  const labels: [string, string][] = [
    [DELIVERY.northBlue, 'Grade 5 Blue'],
    [DELIVERY.northGrade6, 'Grade 6'],
    [DELIVERY.northGreen, 'Grade 5 Green'],
    [DELIVERY.northLastYear, 'Grade 5'],
    [DELIVERY.northDesign, 'After-school club'],
    [DELIVERY.northDrones, 'Drone club'],
    [DELIVERY.southRobotics, 'Grade 5 Blue'],
    [DELIVERY.southMath, 'Grade 5 Blue'],
    [DELIVERY.westRobotics, 'Grade 5'],
  ];
  await tx.delivery.createMany({
    data: labels.map(([id, label]) => ({
      ...DELIVERY_SCOPE[id]!,
      id,
      label,
      academicYear: dates.academicYear(id === DELIVERY.northLastYear ? -1 : 0),
    })),
  });

  await seedTeacherAssignments(tx, dates);
  await seedEnrollments(tx, dates);
  await seedReleasesAndCompletions(tx, dates);
}

/** Runs after submissions exist: ends enrollments, closes last year's delivery and expires two terms. */
export async function closeDeliveries(tx: Tx, dates: SeedDates): Promise<void> {
  const endEnrollment = (deliveryId: string, status: 'COMPLETED' | 'REMOVED', endedDay: number) =>
    tx.deliveryEnrollment.updateMany({
      where: { deliveryId, studentId: STUDENT.drew },
      data: { status, endedAt: dates.at(endedDay), endedById: ADMIN.main },
    });
  await endEnrollment(DELIVERY.northLastYear, 'COMPLETED', -42);
  await endEnrollment(DELIVERY.northBlue, 'REMOVED', -7);
  await tx.delivery.update({
    where: { id: DELIVERY.northLastYear },
    data: { status: 'INACTIVE' },
  });
  // WEST must have no running term, or the school cannot be purged.
  await tx.subscription.updateMany({
    where: { id: { in: Object.values(EXPIRING_SUBSCRIPTION) } },
    data: { endDate: dates.day(-1) },
  });
}
