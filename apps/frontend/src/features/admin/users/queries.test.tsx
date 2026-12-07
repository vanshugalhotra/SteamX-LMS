import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchUsers, renameSteamxId, resetUserPassword } from './api/api';
import type { UserListItem } from './model/types';
import { useActiveStudentSearch, useRenameSteamxId, useResetUserPassword } from './queries';

vi.mock('./api/api', () => ({
  createStudent: vi.fn(),
  createTeacher: vi.fn(),
  fetchUser: vi.fn(),
  fetchUsers: vi.fn(),
  renameSteamxId: vi.fn(),
  resetUserPassword: vi.fn(),
  updateUser: vi.fn(),
  updateUserStatus: vi.fn(),
}));

const mockedFetchUsers = vi.mocked(fetchUsers);
const mockedRenameSteamxId = vi.mocked(renameSteamxId);
const mockedResetUserPassword = vi.mocked(resetUserPassword);

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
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
};

beforeEach(() => vi.resetAllMocks());

describe('active student search', () => {
  it('searches active students by query and delivery school', async () => {
    mockedFetchUsers.mockResolvedValue({ items: [student], page: 1, limit: 20, total: 1 });
    const Wrapper = createWrapper();
    const { result } = renderHook(() => useActiveStudentSearch('Ada', 'school-id'), {
      wrapper: Wrapper,
    });

    await waitFor(() => {
      expect(mockedFetchUsers).toHaveBeenCalledWith({
        page: 1,
        limit: 20,
        q: 'Ada',
        role: 'student',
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
    const { result } = renderHook(() => useActiveStudentSearch('', ''), { wrapper: Wrapper });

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
