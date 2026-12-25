/** Creates schools, class sections and login accounts. Accounts that end up inactive are listed in INACTIVE_USERS. */
import { PasswordService } from '../../../src/auth/services/password.service.js';
import { buildSteamxId } from '../../../src/users/steamx-id/steamx-id.js';
import { seedId, type Tx } from './support.js';

export const DEV_PASSWORD = 'Testing-password-1';

export const SCHOOL = { north: seedId(1), south: seedId(2), west: seedId(3) } as const;

const SECTION = {
  northGrade5Blue: seedId(11),
  northGrade5Green: seedId(12),
  northGrade6: seedId(13),
  southGrade5Blue: seedId(14),
  westGrade5: seedId(15),
} as const;

export const ADMIN = { main: seedId(21), second: seedId(22) } as const;

export const TEACHER = {
  ava: seedId(31),
  theo: seedId(32),
  noor: seedId(33),
  liam: seedId(34),
  wendy: seedId(35),
} as const;

export const STUDENT = {
  alex: seedId(41),
  riley: seedId(42),
  casey: seedId(43),
  jordan: seedId(44),
  drew: seedId(45),
  parker: seedId(46),
  sam: seedId(47),
  taylor: seedId(48),
  cameron: seedId(49),
  winter: seedId(50),
} as const;

const SCHOOLS = [
  {
    id: SCHOOL.north,
    code: 'NORTH',
    name: 'Northstar Learning School',
    streetAddress: '12 Lake View Road',
    city: 'Portland',
    state: 'Oregon',
    postalCode: '97201',
    country: 'United States',
    contactName: 'Nadia Flores',
    contactEmail: 'office@north.test',
    contactPhone: '+1 503 555 0100',
  },
  {
    id: SCHOOL.south,
    code: 'SOUTH',
    name: 'Southridge Academy',
    city: 'Austin',
    state: 'Texas',
    postalCode: '73301',
    country: 'United States',
  },
  {
    id: SCHOOL.west,
    code: 'WEST',
    name: 'Westbrook School (closed)',
    city: 'Denver',
    state: 'Colorado',
    postalCode: '80014',
    country: 'United States',
  },
];

const SCHOOL_CODE = new Map(SCHOOLS.map(({ id, code }) => [id as string, code]));

const SECTIONS = [
  {
    id: SECTION.northGrade5Blue,
    schoolId: SCHOOL.north,
    className: 'Grade 5',
    sectionName: 'Blue',
  },
  {
    id: SECTION.northGrade5Green,
    schoolId: SCHOOL.north,
    className: 'Grade 5',
    sectionName: 'Green',
  },
  { id: SECTION.northGrade6, schoolId: SCHOOL.north, className: 'Grade 6' },
  {
    id: SECTION.southGrade5Blue,
    schoolId: SCHOOL.south,
    className: 'Grade 5',
    sectionName: 'Blue',
  },
  { id: SECTION.westGrade5, schoolId: SCHOOL.west, className: 'Grade 5' },
];

const ADMINS = [
  { id: ADMIN.main, steamxId: 'STEAMX-ADMIN', name: 'Platform Admin', email: 'admin@steamx.test' },
  { id: ADMIN.second, steamxId: 'STEAMX-ADMIN-2', name: 'Second Admin', email: null },
];

const TEACHERS = [
  { id: TEACHER.ava, name: 'Ava Rivers', schoolId: SCHOOL.north, primaryAssignment: 'Robotics' },
  { id: TEACHER.theo, name: 'Theo Martin', schoolId: SCHOOL.north, primaryAssignment: 'Science' },
  { id: TEACHER.noor, name: 'Noor Patel', schoolId: SCHOOL.north, primaryAssignment: null },
  { id: TEACHER.liam, name: 'Liam Chen', schoolId: SCHOOL.south, primaryAssignment: 'Robotics' },
  { id: TEACHER.wendy, name: 'Wendy Shaw', schoolId: SCHOOL.west, primaryAssignment: 'Robotics' },
];

const STUDENTS = [
  {
    id: STUDENT.alex,
    name: 'Alex Morgan',
    section: SECTION.northGrade5Blue,
    guardian: 'Jamie Morgan',
  },
  { id: STUDENT.riley, name: 'Riley Bennett', section: SECTION.northGrade5Blue, guardian: null },
  {
    id: STUDENT.casey,
    name: 'Casey Turner',
    section: SECTION.northGrade5Blue,
    guardian: 'Lee Turner',
  },
  { id: STUDENT.jordan, name: 'Jordan Ellis', section: SECTION.northGrade5Green, guardian: null },
  { id: STUDENT.drew, name: 'Drew Foster', section: SECTION.northGrade6, guardian: 'Kit Foster' },
  { id: STUDENT.parker, name: 'Parker Lane', section: SECTION.northGrade6, guardian: null },
  { id: STUDENT.sam, name: 'Sam Quinn', section: SECTION.northGrade5Blue, guardian: null },
  {
    id: STUDENT.taylor,
    name: 'Taylor Reed',
    section: SECTION.southGrade5Blue,
    guardian: 'Avery Reed',
  },
  { id: STUDENT.cameron, name: 'Cameron Price', section: SECTION.southGrade5Blue, guardian: null },
  { id: STUDENT.winter, name: 'Winter Hale', section: SECTION.westGrade5, guardian: null },
];

const INACTIVE_USERS: string[] = [TEACHER.noor, STUDENT.sam];
const FIRST_LOGIN_USERS: string[] = [STUDENT.jordan];

export type LoginRow = {
  steamxId: string;
  name: string;
  role: string;
  school: string;
  note: string;
};

/** Creates every account ACTIVE: enrollments and submissions of a later-deactivated student need it. */
export async function seedIdentity(tx: Tx): Promise<LoginRow[]> {
  const roles = await tx.role.findMany({ select: { id: true, key: true } });
  const roleId = (key: string): number => {
    const role = roles.find((candidate) => candidate.key === key);
    if (!role) {
      throw new Error(`Role "${key}" is missing; run the migrations first.`);
    }
    return role.id;
  };
  const passwordHash = await new PasswordService().hash(DEV_PASSWORD);

  await tx.school.createMany({ data: SCHOOLS });
  await tx.classSection.createMany({ data: SECTIONS });

  const schoolBySection = new Map<string, string>(
    SECTIONS.map(({ id, schoolId }) => [id, schoolId]),
  );
  const students = STUDENTS.map((student) => ({
    ...student,
    schoolId: schoolBySection.get(student.section)!,
  }));
  // Digits fixed at 000 keep the documented login IDs stable.
  const schoolAccount = (user: { id: string; name: string; schoolId: string }) => ({
    id: user.id,
    name: user.name,
    schoolId: user.schoolId,
    steamxId: buildSteamxId(SCHOOL_CODE.get(user.schoolId)!, user.name, () => 0),
    passwordHash,
    mustChangePassword: FIRST_LOGIN_USERS.includes(user.id),
  });
  const teacherAccounts = TEACHERS.map((teacher) => {
    const account = schoolAccount(teacher);
    const [first] = teacher.name.toLowerCase().split(' ');
    return {
      ...account,
      email: `${first}@${SCHOOL_CODE.get(teacher.schoolId)!.toLowerCase()}.test`,
      roleId: roleId('teacher'),
      userType: 'SCHOOL_STAFF' as const,
    };
  });
  const studentAccounts = students.map((student) => ({
    ...schoolAccount(student),
    roleId: roleId('student'),
    userType: 'STUDENT' as const,
  }));

  await tx.user.createMany({
    data: ADMINS.map((admin) => ({
      ...admin,
      passwordHash,
      mustChangePassword: false,
      roleId: roleId('admin'),
      userType: 'PLATFORM_STAFF' as const,
    })),
  });
  await tx.user.createMany({ data: teacherAccounts });
  await tx.user.createMany({ data: studentAccounts });
  await tx.teacherProfile.createMany({
    data: TEACHERS.map(({ id, schoolId, primaryAssignment }) => ({
      userId: id,
      schoolId,
      primaryAssignment,
    })),
  });
  await tx.studentProfile.createMany({
    data: students.map(({ id, schoolId, section, guardian }) => ({
      userId: id,
      schoolId,
      classSectionId: section,
      guardianName: guardian,
    })),
  });

  const note = (user: { id: string; schoolId: string }): string => {
    if (INACTIVE_USERS.includes(user.id)) return 'INACTIVE, login blocked';
    if (user.schoolId === SCHOOL.west) return 'school INACTIVE, login blocked';
    return FIRST_LOGIN_USERS.includes(user.id) ? 'must change password' : '';
  };
  return [
    ...ADMINS.map(({ steamxId, name }) => ({
      steamxId,
      name,
      role: 'admin',
      school: '-',
      note: '',
    })),
    ...[...teacherAccounts, ...studentAccounts].map((user) => ({
      steamxId: user.steamxId,
      name: user.name,
      role: user.userType === 'STUDENT' ? 'student' : 'teacher',
      school: SCHOOL_CODE.get(user.schoolId)!,
      note: note(user),
    })),
  ];
}

/** Runs last: closes the WEST school and deactivates accounts that already have learning history. */
export async function deactivateAccounts(tx: Tx): Promise<void> {
  await tx.user.updateMany({ where: { id: { in: INACTIVE_USERS } }, data: { status: 'INACTIVE' } });
  await tx.school.update({ where: { id: SCHOOL.west }, data: { status: 'INACTIVE' } });
}
