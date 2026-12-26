import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { PATHS } from '@/lib/paths';

vi.mock('@/features/admin/courses/use-preset-course', () => ({
  usePresetCourse: () => ({ course: undefined, isLoading: false }),
}));
vi.mock('@/features/admin/schools/use-preset-school', () => ({
  usePresetSchool: () => ({ school: undefined, isLoading: false }),
}));
vi.mock('../components/DeliveryForm', () => ({
  DeliveryForm: ({
    onCreated,
    onCancel,
  }: {
    onCreated: (delivery: { id: string }) => void;
    onCancel: () => void;
  }) => (
    <>
      <button type="button" onClick={onCancel}>
        Cancel
      </button>
      <button
        type="button"
        onClick={() => {
          onCreated({ id: 'delivery-1' });
        }}
      >
        Save
      </button>
    </>
  ),
}));

import { DeliveryCreatePage } from './DeliveryCreatePage';

const LIST_VIEW = `${PATHS.admin.deliveries}?status=ACTIVE&page=2`;

function renderPage(state?: { from: string }) {
  const router = createMemoryRouter(
    [
      { path: PATHS.admin.deliveryNew, element: <DeliveryCreatePage /> },
      { path: '*', element: null },
    ],
    { initialEntries: [{ pathname: PATHS.admin.deliveryNew, state }] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

const urlOf = ({ state }: ReturnType<typeof renderPage>) =>
  `${state.location.pathname}${state.location.search}`;

describe('DeliveryCreatePage', () => {
  it('returns to the list view it was opened from', async () => {
    const router = renderPage({ from: LIST_VIEW });

    expect(screen.getByRole('link', { name: 'Deliveries' })).toHaveAttribute('href', LIST_VIEW);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(urlOf(router)).toBe(LIST_VIEW);
  });

  it('returns to the plain list when opened directly', async () => {
    const router = renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(urlOf(router)).toBe(PATHS.admin.deliveries);
  });

  it('opens the teachers of a new delivery and keeps the list view for later', async () => {
    const router = renderPage({ from: LIST_VIEW });
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(urlOf(router)).toBe(PATHS.admin.deliveryTeachers('delivery-1'));
    expect(router.state.location.state).toEqual({ from: LIST_VIEW });
  });
});
