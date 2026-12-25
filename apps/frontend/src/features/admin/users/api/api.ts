import { apiFetch } from '@/lib/api-client';
import type { Paginated } from '@/lib/pagination';
import { buildListSearchParams } from '@/lib/search-params';
import type {
  CreateAdminPayload,
  CreateStudentPayload,
  CreateTeacherPayload,
  UpdateUserPayload,
  User,
  UserListItem,
  UserListParams,
  UserStatus,
} from '../model/types';
import { USER_ENDPOINTS } from './endpoints';

/** GET /users */
export function fetchUsers({
  page,
  limit,
  q,
  role,
  status,
  schoolId,
  classSectionId,
  sort,
}: UserListParams) {
  const search = buildListSearchParams(page, limit, {
    role,
    q,
    status: status === 'ALL' ? undefined : status,
    schoolId,
    classSectionId,
    sort,
  });
  return apiFetch<Paginated<UserListItem>>(`${USER_ENDPOINTS.list}?${search.toString()}`);
}

/** GET /users/:id */
export function fetchUser(id: string) {
  return apiFetch<User>(USER_ENDPOINTS.byId(id));
}

/** POST /users/admins */
export function createAdmin(payload: CreateAdminPayload) {
  return apiFetch<User>(USER_ENDPOINTS.admins, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/** POST /users/teachers */
export function createTeacher(payload: CreateTeacherPayload) {
  return apiFetch<User>(USER_ENDPOINTS.teachers, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/** POST /users/students */
export function createStudent(payload: CreateStudentPayload) {
  return apiFetch<User>(USER_ENDPOINTS.students, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/** PATCH /users/:id */
export function updateUser(id: string, payload: UpdateUserPayload) {
  return apiFetch<User>(USER_ENDPOINTS.byId(id), {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

/** DELETE /users/:id. Only works for users with no history. */
export function deleteUser(id: string) {
  return apiFetch<null>(USER_ENDPOINTS.byId(id), { method: 'DELETE' });
}

/** PATCH /users/:id/status (not part of the normal update). */
export function updateUserStatus(id: string, status: UserStatus) {
  return apiFetch<User>(USER_ENDPOINTS.status(id), {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

/** POST /users/:id/reset-password - Reset a user's password. */
export function resetUserPassword(id: string, newPassword: string): Promise<void> {
  return apiFetch(USER_ENDPOINTS.resetPassword(id), {
    method: 'POST',
    body: JSON.stringify({ newPassword }),
  });
}

/** PATCH /users/:id/steamx-id - Rename a user's SteamX ID. */
export function renameSteamxId(id: string, steamxId: string) {
  return apiFetch<User>(USER_ENDPOINTS.renameSteamxId(id), {
    method: 'PATCH',
    body: JSON.stringify({ steamxId }),
  });
}
