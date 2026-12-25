import type { UserSort } from './sort';

// TODO: these mirror the backend DTOs by hand
export type UserRoleKey = 'admin' | 'teacher' | 'student';
export type UserType = 'PLATFORM_STAFF' | 'SCHOOL_STAFF' | 'STUDENT';
export type UserStatus = 'ACTIVE' | 'INACTIVE';
export type UserStatusFilter = UserStatus | 'ALL';

export interface UserProfile {
  guardianName?: string | null;
  classSectionId?: string;
  primaryAssignment?: string | null;
}

/** GET /users/:id and create/update responses. */
export interface User {
  id: string;
  steamxId: string;
  name: string;
  email: string | null;
  status: UserStatus;
  role: { key: string; name: string };
  userType: UserType;
  schoolId: string | null;
  createdAt: string;
  mustChangePassword: boolean;
  profile: UserProfile | null;
}

export type UserListItem = Omit<User, 'profile'>;

export interface UserListParams {
  page: number;
  limit: number;
  q: string;
  /** Leave out to list every role. */
  role?: UserRoleKey;
  status: UserStatusFilter;
  /** Platform staff can filter by school; school users are scoped by the backend. */
  schoolId?: string;
  /** Students only: their current class. */
  classSectionId?: string;
  sort?: UserSort;
}

export interface CreateAdminPayload {
  id: string;
  /** Admins choose their own ID; school users get a generated one. */
  steamxId: string;
  name: string;
  password: string;
  email?: string | null;
}

export interface CreateTeacherPayload {
  id: string;
  name: string;
  password: string;
  email?: string | null;
  primaryAssignment?: string | null;
  /** Required for platform staff (they have no school of their own). */
  schoolId?: string;
}

export interface CreateStudentPayload {
  id: string;
  name: string;
  password: string;
  classSectionId: string;
  guardianName?: string | null;
  schoolId?: string;
}

/** PATCH /users/:id. Send only fields that apply to the user's type. */
export interface UpdateUserPayload {
  name?: string;
  email?: string | null;
  primaryAssignment?: string | null; // teachers only
  guardianName?: string | null; // students only
  classSectionId?: string; // students only
}
