import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PATHS } from '@/lib/paths';
import type { AuthProfile } from './api/api';
import { getHomePath } from './model/redirects';

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('@/lib/query-client', () => ({ queryClient: { query } }));

import { changePasswordLoader, guestOnlyLoader, homeLoader, roleProtectedLoader } from './loaders';

const profile = (mustChangePassword: boolean, roleKey = 'admin') =>
  ({ mustChangePassword, roleKey }) as AuthProfile;
const redirectTarget = (result: unknown) => (result as Response).headers.get('Location');

const openPage = (role: 'admin' | 'teacher' | 'student', path = '/') =>
  roleProtectedLoader(role)({ request: new Request(`https://lms.example${path}`) });

describe('auth route guards', () => {
  beforeEach(() => {
    query.mockReset();
  });

  it('redirects root guests to login and authenticated users to their role home', async () => {
    query.mockResolvedValueOnce(null);
    expect(redirectTarget(homeLoader())).toBe(PATHS.login);
    expect(await guestOnlyLoader()).toBeNull();

    query.mockResolvedValueOnce(profile(false, 'teacher'));
    expect(redirectTarget(await guestOnlyLoader())).toBe(PATHS.teacher.dashboard);
  });

  describe('changePasswordLoader', () => {
    it('redirects guests to login', async () => {
      query.mockResolvedValue(null);
      expect(redirectTarget(await changePasswordLoader())).toBe(PATHS.login);
    });

    it.each([true, false])('lets signed-in users through (must change: %s)', async (mustChange) => {
      const session = profile(mustChange);
      query.mockResolvedValue(session);
      expect(await changePasswordLoader()).toBe(session);
    });
  });

  describe('guestOnlyLoader', () => {
    it('lets guests see the login page', async () => {
      query.mockResolvedValue(null);
      expect(await guestOnlyLoader()).toBeNull();
    });

    it('sends a signed-in user home', async () => {
      query.mockResolvedValue(profile(false));
      expect(redirectTarget(await guestOnlyLoader())).toBe(getHomePath(profile(false)));
    });

    it('sends a signed-in user who must change password to change-password', async () => {
      query.mockResolvedValue(profile(true));
      expect(redirectTarget(await guestOnlyLoader())).toBe(PATHS.changePassword);
    });
  });

  describe('roleProtectedLoader', () => {
    it('sends a user who must change password there, even on their own role pages', async () => {
      query.mockResolvedValue(profile(true, 'teacher'));
      expect(redirectTarget(await openPage('teacher'))).toBe(PATHS.changePassword);
    });

    it('sends guests to login with the page to return to', async () => {
      query.mockResolvedValue(null);
      const path = `${PATHS.student.courses}?page=2`;
      const target = new URL(redirectTarget(await openPage('student', path)) ?? '', 'https://x.y');
      expect(target.pathname).toBe(PATHS.login);
      expect(target.searchParams.get('from')).toBe(path);
    });

    it('sends teachers away from admin routes to their dashboard', async () => {
      query.mockResolvedValue(profile(false, 'teacher'));
      expect(redirectTarget(await openPage('admin'))).toBe(PATHS.teacher.dashboard);
    });

    it('sends admins away from teacher routes to the admin dashboard', async () => {
      query.mockResolvedValue(profile(false, 'admin'));
      expect(redirectTarget(await openPage('teacher'))).toBe(PATHS.admin.dashboard);
    });

    it('sends non-students away from student routes to their own home', async () => {
      query.mockResolvedValue(profile(false, 'teacher'));
      expect(redirectTarget(await openPage('student'))).toBe(PATHS.teacher.dashboard);
    });

    it('allows a student through and sends students home to the dashboard', async () => {
      const session = profile(false, 'student');
      query.mockResolvedValue(session);
      expect(await openPage('student')).toBe(session);
      expect(getHomePath(session)).toBe(PATHS.student.dashboard);
    });

    it('allows a user with the required role through', async () => {
      const session = profile(false, 'teacher');
      query.mockResolvedValue(session);
      expect(await openPage('teacher')).toBe(session);
    });
  });
});
