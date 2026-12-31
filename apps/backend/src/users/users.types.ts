import type { Prisma } from '../generated/prisma/client.js';

export const USER_LIST_SELECT = {
  id: true,
  steamxId: true,
  name: true,
  email: true,
  status: true,
  role: { select: { key: true, name: true } },
  userType: true,
  schoolId: true,
  createdAt: true,
  mustChangePassword: true,
} satisfies Prisma.UserSelect;

export const USER_DETAIL_SELECT = {
  ...USER_LIST_SELECT,
  studentProfile: {
    select: {
      guardianName: true,
      classSectionId: true,
      classSection: { select: { className: true, sectionName: true } },
    },
  },
  teacherProfile: { select: { primaryAssignment: true } },
} satisfies Prisma.UserSelect;

export type UserListRecord = Prisma.UserGetPayload<{ select: typeof USER_LIST_SELECT }>;
export type UserDetailRecord = Prisma.UserGetPayload<{ select: typeof USER_DETAIL_SELECT }>;
