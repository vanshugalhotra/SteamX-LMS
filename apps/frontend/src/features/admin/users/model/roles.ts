import { PATHS } from '@/lib/paths';
import type { UserRoleKey, UserType } from './types';

interface UserRole {
  /** Sentence-case name, e.g. for "Teacher not found". */
  label: string;
  plural: string;
  userType: UserType;
  listPath: string;
}

/** What differs between the admin, teacher and student pages when they show the same screen. */
export const USER_ROLES: Record<UserRoleKey, UserRole> = {
  admin: {
    label: 'Admin',
    plural: 'Admins',
    userType: 'PLATFORM_STAFF',
    listPath: PATHS.admin.admins,
  },
  teacher: {
    label: 'Teacher',
    plural: 'Teachers',
    userType: 'SCHOOL_STAFF',
    listPath: PATHS.admin.teachers,
  },
  student: {
    label: 'Student',
    plural: 'Students',
    userType: 'STUDENT',
    listPath: PATHS.admin.students,
  },
};
