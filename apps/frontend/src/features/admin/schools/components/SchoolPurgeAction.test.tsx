import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { TestRouter } from '@/test/TestRouter';
import { userKeys } from '@/features/admin/users/queries';
import type { School, SchoolPurgeResponse } from '../model/types';
import { schoolKeys } from '../queries';
import { purgeSchool } from '../api/api';
import { SchoolPurgeAction } from './SchoolPurgeAction';

const toastMocks = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock('sonner', () => ({ toast: toastMocks }));
vi.mock('../api/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/api')>()),
  purgeSchool: vi.fn(),
}));

const school: School = {
  id: 'school-1',
  code: 'GPS-12',
  name: 'Greenfield Public School',
  streetAddress: null,
  city: 'Jaipur',
  state: 'Rajasthan',
  postalCode: '302001',
  country: 'India',
  contactName: null,
  contactEmail: null,
  contactPhone: null,
  status: 'INACTIVE',
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
};

const purgeResult: SchoolPurgeResponse = {
  submission_files: 2,
  submission_answers: 1,
  submissions: 3,
  assignment_item_options: 0,
  assignment_items: 4,
  assignments: 2,
  lesson_completions: 5,
  delivery_lesson_releases: 1,
  delivery_enrollments: 4,
  delivery_teachers: 2,
  deliveries: 3,
  subscriptions: 0,
  student_profiles: 4,
  teacher_profiles: 2,
  users: 6,
  class_sections: 2,
  schools: 1,
};

function renderAction(currentSchool = school) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  const remove = vi.spyOn(queryClient, 'removeQueries');
  const onPurged = vi.fn();
  render(
    <QueryClientProvider client={queryClient}>
      <TestRouter>
        <SchoolPurgeAction school={currentSchool} onPurged={onPurged} />
      </TestRouter>
    </QueryClientProvider>,
  );
  return { queryClient, invalidate, remove, onPurged };
}

beforeEach(() => {
  vi.mocked(purgeSchool).mockReset();
  toastMocks.success.mockReset();
  toastMocks.error.mockReset();
});

describe('SchoolPurgeAction', () => {
  it('disables purging for active schools and explains how to proceed', () => {
    renderAction({ ...school, status: 'ACTIVE' });

    expect(screen.getByRole('button', { name: 'Permanently delete school data' })).toBeDisabled();
    expect(screen.getByText('Deactivate the school first')).toBeInTheDocument();
  });

  it('requires the exact school code and sends only one request while pending', async () => {
    const user = userEvent.setup();
    let resolvePurge: ((result: SchoolPurgeResponse) => void) | undefined;
    vi.mocked(purgeSchool).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePurge = resolve;
        }),
    );
    const { invalidate, remove, onPurged } = renderAction();

    await user.click(screen.getByRole('button', { name: 'Permanently delete school data' }));
    const dialog = screen.getByRole('dialog', {
      name: 'Permanently delete all data of Greenfield Public School?',
    });
    expect(dialog).toHaveTextContent(
      'All users, deliveries, enrollments, assignments, submissions',
    );
    expect(dialog).toHaveTextContent('Course content and the asset library are not affected.');
    expect(dialog).toHaveTextContent('This cannot be undone.');
    const input = within(dialog).getByRole('textbox', { name: 'Type GPS-12 to confirm' });
    const confirmButton = within(dialog).getByRole('button', {
      name: 'Permanently delete data',
    });

    expect(confirmButton).toBeDisabled();
    await user.type(input, 'gps-12');
    expect(confirmButton).toBeDisabled();
    await user.clear(input);
    await user.type(input, 'GPS-12');
    expect(confirmButton).toBeEnabled();

    await user.click(confirmButton);
    await user.click(confirmButton);
    expect(purgeSchool).toHaveBeenCalledTimes(1);
    expect(purgeSchool).toHaveBeenCalledWith(school.id, school.code);
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(confirmButton).toHaveAttribute('aria-disabled', 'true');

    resolvePurge?.(purgeResult);
    await waitFor(() => {
      expect(onPurged).toHaveBeenCalledOnce();
    });
    expect(toastMocks.success).toHaveBeenCalledWith(
      'School data permanently deleted. 42 rows deleted.',
    );
    expect(invalidate).toHaveBeenCalledWith({ queryKey: schoolKeys.lists() });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: userKeys.all });
    expect(remove).toHaveBeenCalledWith({ queryKey: schoolKeys.detail(school.id) });
  });

  it.each([
    [400, 'SCHOOL_CONFIRMATION_MISMATCH', 'The school code did not match.'],
    [409, 'SCHOOL_NOT_INACTIVE', 'Deactivate the school first, then try again.'],
    [
      409,
      'SCHOOL_HAS_ACTIVE_SUBSCRIPTION',
      'This school still has a current or future subscription.',
    ],
    [
      403,
      'SCHOOL_PURGE_PERMISSION_REQUIRED',
      "The server isn't permitted to permanently delete school data.",
    ],
  ])('keeps the confirmation open for %s %s', async (status, code, message) => {
    const user = userEvent.setup();
    vi.mocked(purgeSchool).mockRejectedValueOnce(new ApiError(status, 'Backend error', { code }));
    renderAction();

    await user.click(screen.getByRole('button', { name: 'Permanently delete school data' }));
    const dialog = screen.getByRole('dialog', {
      name: 'Permanently delete all data of Greenfield Public School?',
    });
    await user.type(within(dialog).getByRole('textbox'), school.code);
    await user.click(within(dialog).getByRole('button', { name: 'Permanently delete data' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(message);
    expect(dialog).toBeInTheDocument();
  });

  it('closes on 404, refreshes the school list, and reports that the school is gone', async () => {
    const user = userEvent.setup();
    vi.mocked(purgeSchool).mockRejectedValueOnce(new ApiError(404, 'Not found'));
    const { invalidate, onPurged } = renderAction();

    await user.click(screen.getByRole('button', { name: 'Permanently delete school data' }));
    const dialog = screen.getByRole('dialog', {
      name: 'Permanently delete all data of Greenfield Public School?',
    });
    await user.type(within(dialog).getByRole('textbox'), school.code);
    await user.click(within(dialog).getByRole('button', { name: 'Permanently delete data' }));

    await waitFor(() => {
      expect(onPurged).toHaveBeenCalledOnce();
    });
    expect(dialog).not.toBeVisible();
    expect(toastMocks.error).toHaveBeenCalledWith('School no longer exists', { duration: 10_000 });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: schoolKeys.lists() });
  });
});
