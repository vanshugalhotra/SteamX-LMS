import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import {
  createTeacher,
  deleteUser,
  fetchUsers,
  renameSteamxId,
  resetUserPassword,
} from './api/api';
import type { AuthProfile } from '@/features/auth/api/api';
import { sessionQueryOptions } from '@/features/auth/queries';
import type { UserListItem } from './model/types';
import {
  useActiveTeacherSearch,
  useCreateTeacher,
  useDeleteUser,
  useRenameSteamxId,
  useResetUserPassword,
  userKeys,
} from './queries';

vi.mock('./api/api', () => ({
  createAdmin: vi.fn(),
  createStudent: vi.fn(),
  createTeacher: vi.fn(),
  deleteUser: vi.fn(),
  fetchUser: vi.fn(),
  fetchUsers: vi.fn(),
  renameSteamxId: vi.fn(),
  resetUserPassword: vi.fn(),
  updateUser: vi.fn(),
  updateUserStatus: vi.fn(),
}));

const mockedFetchUsers = vi.mocked(fetchUsers);
const mockedCreateTeacher = vi.mocked(createTeacher);
const mockedRenameSteamxId = vi.mocked(renameSteamxId);
const mockedResetUserPassword = vi.mocked(resetUserPassword);

function createWrapper(
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  }),
) {
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  }
  return Wrapper;
}

const student: UserListItem = {
  id: 'student-id',
  steamxId: 'STU-001',
  name: 'Ada Student',
  email: null,
  status: 'ACTIVE',
  role: { key: 'student', name: 'Student' },
  userType: 'STUDENT',
  schoolId: 'school-id',
  createdAt: '2026-11-18T00:00:00.000Z',
  mustChangePassword: false,
};

beforeEach(() => vi.resetAllMocks());

describe('create-user duplicate handling', () => {
  it('invalidates user data when the server reports a duplicate create', async () => {
    const error = new ApiError(409, 'Duplicate request', { code: 'DUPLICATE_REQUEST' });
    mockedCreateTeacher.mockRejectedValue(error);
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    const Wrapper = createWrapper(queryClient);
    const { result } = renderHook(() => useCreateTeacher(), { wrapper: Wrapper });

    await expect(
      result.current.mutateAsync({
        id: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Taylor Teacher',
        password: 'Password123',
      }),
    ).rejects.toBe(error);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: userKeys.all });
  });
});

describe('active teacher search', () => {
  it('searches active teachers by query and delivery school', async () => {
    mockedFetchUsers.mockResolvedValue({ items: [student], page: 1, limit: 20, total: 1 });
    const Wrapper = createWrapper();
    const { result } = renderHook(() => useActiveTeacherSearch('Taylor', 'school-id'), {
      wrapper: Wrapper,
    });

    await waitFor(() => {
      expect(mockedFetchUsers).toHaveBeenCalledWith({
        page: 1,
        limit: 20,
        q: 'Taylor',
        role: 'teacher',
        status: 'ACTIVE',
        schoolId: 'school-id',
      });
    });
    await waitFor(() => {
      expect(result.current.options).toEqual([
        { value: 'student-id', label: 'Ada Student', description: 'STU-001' },
      ]);
    });
  });

  it('does not search without a school context', () => {
    const Wrapper = createWrapper();
    const { result } = renderHook(() => useActiveTeacherSearch('', ''), { wrapper: Wrapper });

    expect(result.current.options).toEqual([]);
    expect(mockedFetchUsers).not.toHaveBeenCalled();
  });
});

describe('rename SteamX ID mutation', () => {
  it('calls renameSteamxId with correct parameters', async () => {
    const mockUser = {
      id: 'user-123',
      steamxId: 'OLD-ID',
      name: 'Test User',
      email: 'test@example.com',
      status: 'ACTIVE' as const,
      role: { key: 'student', name: 'Student' },
      userType: 'STUDENT' as const,
      schoolId: 'school-1',
      createdAt: '2026-11-18T00:00:00.000Z',
      mustChangePassword: false,
      profile: null,
    };

    mockedRenameSteamxId.mockResolvedValue({
      ...mockUser,
      steamxId: 'NEW-ID',
    });

    const Wrapper = createWrapper();
    const { result } = renderHook(() => useRenameSteamxId(), { wrapper: Wrapper });

    result.current.mutate({ id: 'user-123', steamxId: 'NEW-ID' });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
      expect(mockedRenameSteamxId).toHaveBeenCalledWith('user-123', 'NEW-ID');
    });
  });

  it('refreshes the session only when the signed-in user changed', async () => {
    const queryClient = new QueryClient();
    const session: AuthProfile = {
      id: 'me',
      steamxId: 'ADM-ME',
      name: 'Me',
      roleKey: 'admin',
      userType: 'PLATFORM_STAFF',
      schoolId: null,
      mustChangePassword: false,
    };
    queryClient.setQueryData(sessionQueryOptions.queryKey, session);
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    const { result } = renderHook(() => useRenameSteamxId(), {
      wrapper: createWrapper(queryClient),
    });
    const renamed = { ...student, mustChangePassword: false, profile: null };

    mockedRenameSteamxId.mockResolvedValue({ ...renamed, id: 'other' });
    await result.current.mutateAsync({ id: 'other', steamxId: 'ADM-X' });
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: sessionQueryOptions.queryKey });

    mockedRenameSteamxId.mockResolvedValue({ ...renamed, id: 'me' });
    await result.current.mutateAsync({ id: 'me', steamxId: 'ADM-Y' });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: sessionQueryOptions.queryKey });
  });

  it('handles rename errors gracefully', async () => {
    const error = new Error('Rename failed');
    mockedRenameSteamxId.mockRejectedValue(error);

    const Wrapper = createWrapper();
    const { result } = renderHook(() => useRenameSteamxId(), { wrapper: Wrapper });

    result.current.mutate({ id: 'user-123', steamxId: 'NEW-ID' });

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });
  });
});

describe('useDeleteUser', () => {
  it('refreshes lists but not the deleted user', async () => {
    vi.mocked(deleteUser).mockResolvedValue(null);
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    const { result } = renderHook(() => useDeleteUser(), { wrapper: createWrapper(queryClient) });

    await result.current.mutateAsync('user-id');

    expect(invalidate).toHaveBeenCalledExactlyOnceWith({ queryKey: userKeys.lists() });
  });
});

describe('useDeleteUser when it fails', () => {
  it.each([
    { status: 404, refreshes: 1 },
    { status: 409, refreshes: 0 },
  ])('refreshes lists $refreshes times after a $status', async ({ status, refreshes }) => {
    vi.mocked(deleteUser).mockRejectedValue(new ApiError(status, 'x'));
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    const { result } = renderHook(() => useDeleteUser(), { wrapper: createWrapper(queryClient) });

    await expect(result.current.mutateAsync('user-id')).rejects.toThrow();

    expect(invalidate).toHaveBeenCalledTimes(refreshes);
  });
});

describe('useResetUserPassword', () => {
  it('resets user password', async () => {
    mockedResetUserPassword.mockResolvedValue(undefined);
    const Wrapper = createWrapper();
    const { result } = renderHook(() => useResetUserPassword(), { wrapper: Wrapper });

    result.current.mutate({ id: 'user-id', newPassword: 'NewPassword123!' });

    await waitFor(() => {
      expect(mockedResetUserPassword).toHaveBeenCalledWith('user-id', 'NewPassword123!');
      expect(result.current.isSuccess).toBe(true);
    });
  });
});
