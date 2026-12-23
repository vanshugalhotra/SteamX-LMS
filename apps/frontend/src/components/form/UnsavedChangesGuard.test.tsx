import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { UnsavedChangesGuard } from './UnsavedChangesGuard';

function renderGuard(when: boolean) {
  const router = createMemoryRouter(
    [
      { path: '/form', element: <UnsavedChangesGuard when={when} /> },
      { path: '/list', element: <p>List page</p> },
    ],
    { initialEntries: ['/form'] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

function closeTab() {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event;
}

describe('UnsavedChangesGuard', () => {
  it('asks before leaving, and stays or leaves as chosen', async () => {
    const user = userEvent.setup();
    const router = renderGuard(true);

    await act(() => router.navigate('/list'));
    expect(screen.getByRole('dialog', { name: 'Discard unsaved changes?' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(router.state.location.pathname).toBe('/form');

    await act(() => router.navigate('/list'));
    await user.click(screen.getByRole('button', { name: 'Discard changes' }));
    expect(await screen.findByText('List page')).toBeInTheDocument();
  });

  it('lets a page leave after it deleted its own record', async () => {
    const router = renderGuard(true);

    await act(() => router.navigate('/list', { state: { discardChanges: true } }));

    expect(screen.getByText('List page')).toBeInTheDocument();
  });

  it('warns on refresh or tab close only while there are changes', () => {
    renderGuard(true);
    expect(closeTab().defaultPrevented).toBe(true);
  });

  it('does nothing without changes', async () => {
    const router = renderGuard(false);
    expect(closeTab().defaultPrevented).toBe(false);

    await act(() => router.navigate('/list'));

    expect(screen.getByText('List page')).toBeInTheDocument();
  });
});
