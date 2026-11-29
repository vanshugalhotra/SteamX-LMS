import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { PATHS } from '@/lib/paths';
import { StudentLayout } from './StudentLayout';

vi.mock('@/features/auth/queries', () => ({
  useSession: () => ({ name: 'Alex Student' }),
  useLogout: () => ({ isPending: false, mutate: vi.fn() }),
}));

function renderLayout() {
  return render(
    <MemoryRouter initialEntries={[PATHS.student.courses]}>
      <Routes>
        <Route element={<StudentLayout />}>
          <Route path={PATHS.student.dashboard} element={<h1>Dashboard content</h1>} />
          <Route path={PATHS.student.courses} element={<h1>Courses content</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('StudentLayout navigation', () => {
  it('supports active navigation, opening the mobile menu, and Escape focus restoration', async () => {
    const user = userEvent.setup();
    renderLayout();

    expect(screen.getByRole('link', { name: 'Courses' })).toHaveAttribute('aria-current', 'page');
    const openButton = screen.getByRole('button', { name: 'Open navigation menu' });
    await user.click(openButton);
    expect(screen.getByRole('button', { name: 'Close menu' })).toHaveFocus();
    expect(openButton).toHaveAttribute('aria-expanded', 'true');

    await user.tab({ shift: true });
    expect(screen.getByRole('link', { name: 'Student dashboard' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Sign out' })).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(openButton).toHaveAttribute('aria-expanded', 'false');
    expect(openButton).toHaveFocus();
  });
});
