import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { refreshAfterDelete } from '@/lib/refresh-after-delete';
import { refreshAfterRefusal } from '@/lib/refresh-after-refusal';
import { useMemo } from 'react';
import {
  createAdmin,
  createStudent,
  createTeacher,
  deleteUser,
  fetchUser,
  fetchUsers,
  renameSteamxId,
  resetUserPassword,
  updateUser,
  updateUserStatus,
} from './api/api';
import type { UpdateUserPayload, User, UserListParams, UserStatus } from './model/types';
import type { AsyncSearchResult } from '@/components/ui/async-select';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { LIST_SEARCH_MAX_LENGTH } from '@/lib/use-url-list-params';
import { API_ERROR_CODE, hasErrorCode } from '@/lib/api-errors';
import { sessionQueryOptions } from '@/features/auth/queries';

export const userKeys = {
  all: ['users'] as const,
  lists: () => [...userKeys.all, 'list'] as const,
  list: (params: UserListParams) => [...userKeys.lists(), params] as const,
  detail: (id: string) => [...userKeys.all, 'detail', id] as const,
};

export function usersQueryOptions(params: UserListParams) {
  return queryOptions({
    queryKey: userKeys.list(params),
    queryFn: () => fetchUsers(params),
    placeholderData: keepPreviousData,
  });
}

export function useUsers(params: UserListParams) {
  return useQuery(usersQueryOptions(params));
}

/**
 * A user in the school with exactly this name, for the duplicate warning. It is only a hint, so
 * callers ignore loading and errors.
 */
export function useSameNameUser(role: 'teacher' | 'student', schoolId: string, name: string) {
  const { data } = useQuery({
    ...usersQueryOptions({
      page: 1,
      limit: 20,
      q: name.slice(0, LIST_SEARCH_MAX_LENGTH),
      role,
      status: 'ALL',
      schoolId,
    }),
    placeholderData: undefined,
    enabled: schoolId !== '' && name !== '',
  });
  return data?.items.find((user) => user.name.toLowerCase() === name.toLowerCase());
}

/** Searches active teachers within the selected delivery's school. */
export function useActiveTeacherSearch(search: string, schoolId: string): AsyncSearchResult {
  const q = useDebouncedValue(search.trim());
  const { data, isPending, isError, isPlaceholderData } = useQuery({
    ...usersQueryOptions({
      page: 1,
      limit: 20,
      q,
      role: 'teacher',
      status: 'ACTIVE',
      schoolId,
    }),
    enabled: schoolId !== '',
  });
  const options = useMemo(
    () =>
      (data?.items ?? []).map((teacher) => ({
        value: teacher.id,
        label: teacher.name,
        description: teacher.steamxId,
      })),
    [data],
  );
  return {
    options,
    isPending,
    isError,
    isStale: isPlaceholderData || q !== search.trim(),
    total: data?.total,
  };
}

/** Searches admins and teachers of every school, inactive ones too. Loads nobody until text is typed. */
export function useStaffSearch(search: string): AsyncSearchResult {
  const q = useDebouncedValue(search.trim());
  // The API filters by one role at a time, and without a role it would also return students.
  const params = { page: 1, limit: 10, q, status: 'ALL' } as const;
  const enabled = q !== '';
  const admins = useQuery({ ...usersQueryOptions({ ...params, role: 'admin' }), enabled });
  const teachers = useQuery({ ...usersQueryOptions({ ...params, role: 'teacher' }), enabled });
  if (search.trim() === '') return { options: [], isPending: false, isError: false };
  const options = [
    ...(admins.data?.items ?? []).map((user) => ({ user, role: 'Admin' })),
    ...(teachers.data?.items ?? []).map((user) => ({ user, role: 'Teacher' })),
  ].map(({ user, role }) => ({
    value: user.id,
    label: user.name,
    description: `${role} · ${user.steamxId}`,
  }));
  return {
    options,
    isPending: admins.isPending || teachers.isPending,
    isError: admins.isError || teachers.isError,
    isStale: admins.isPlaceholderData || teachers.isPlaceholderData || q !== search.trim(),
    total: (admins.data?.total ?? 0) + (teachers.data?.total ?? 0),
  };
}

export function useUser(id: string) {
  return useQuery({
    queryKey: userKeys.detail(id),
    queryFn: () => fetchUser(id),
    enabled: id !== '',
  });
}

// Mutations invalidate `userKeys.all`, so lists and details refresh together (delete is the exception).
function useInvalidateUsers() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: userKeys.all });
}

/** Admins can edit their own account, so the name and ID shown in the sidebar must follow. */
function useInvalidateChangedUser() {
  const queryClient = useQueryClient();
  const invalidateUsers = useInvalidateUsers();
  return async (user: User) => {
    if (queryClient.getQueryData(sessionQueryOptions.queryKey)?.id === user.id) {
      await queryClient.invalidateQueries({ queryKey: sessionQueryOptions.queryKey });
    }
    await invalidateUsers();
  };
}

function useCreateUserMutation<TPayload>(mutationFn: (payload: TPayload) => Promise<User>) {
  const invalidate = useInvalidateUsers();
  return useMutation({
    mutationFn,
    // The variables hold the new password; drop them as soon as nothing is watching.
    gcTime: 0,
    onSuccess: invalidate,
    onError: (error) =>
      hasErrorCode(error, API_ERROR_CODE.DUPLICATE_REQUEST) ? invalidate() : undefined,
  });
}

export function useCreateAdmin() {
  return useCreateUserMutation(createAdmin);
}

export function useCreateTeacher() {
  return useCreateUserMutation(createTeacher);
}

export function useCreateStudent() {
  return useCreateUserMutation(createStudent);
}

export function useUpdateUser() {
  const invalidate = useInvalidateChangedUser();
  const refresh = useInvalidateUsers();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateUserPayload }) => updateUser(id, body),
    onSuccess: invalidate,
    onError: refreshAfterRefusal(refresh),
  });
}

export function useUpdateUserStatus() {
  const invalidate = useInvalidateUsers();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: UserStatus }) =>
      updateUserStatus(id, status),
    onSuccess: invalidate,
    onError: refreshAfterRefusal(invalidate),
  });
}

export function useDeleteUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteUser,
    // Lists only: the edit page is still open, and refetching the deleted user would return 404.
    ...refreshAfterDelete(() => queryClient.invalidateQueries({ queryKey: userKeys.lists() })),
  });
}

export function useResetUserPassword() {
  const invalidate = useInvalidateUsers();
  return useMutation({
    mutationFn: ({ id, newPassword }: { id: string; newPassword: string }) =>
      resetUserPassword(id, newPassword),
    gcTime: 0,
    onSuccess: invalidate,
  });
}

export function useRenameSteamxId() {
  const invalidate = useInvalidateChangedUser();
  return useMutation({
    mutationFn: ({ id, steamxId }: { id: string; steamxId: string }) =>
      renameSteamxId(id, steamxId),
    onSuccess: invalidate,
  });
}
