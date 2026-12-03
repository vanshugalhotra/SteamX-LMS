import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router';
import { PATHS } from '@/lib/paths';
import { AdminLayout } from './AdminLayout';
import { HeaderSlot } from './HeaderSlot';

vi.mock('@/features/auth/queries', () => ({
  useSession: () => ({ name: 'Alex Admin', roleKey: 'admin' }),
}));

vi.mock('@/features/auth/components/LogoutButton', () => ({
  LogoutButton: () => <button type="button">Sign out</button>,
}));

vi.mock('@/components/PortalSidebarAccount', () => ({
  PortalSidebarAccount: () => (
    <div>
      <button type="button">Sign out</button>
    </div>
  ),
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderLayout(initialPath = PATHS.admin.schools) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path={PATHS.admin.base} element={<AdminLayout />}>
          <Route
            path="schools"
            element={
              <>
                <HeaderSlot>
                  <input type="search" aria-label="Search by name or code" />
                </HeaderSlot>
                <h1>Schools page</h1>
              </>
            }
          />
          <Route path="schools/new" element={<h1>Add school page</h1>} />
          <Route path="teachers" element={<h1>Teachers page</h1>} />
          <Route path="teachers/new" element={<h1>Add teacher page</h1>} />
          <Route path="dashboard" element={<h1>Dashboard page</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('AdminLayout navigation', () => {
  it('marks the most specific school route current and moves route focus to the main landmark', async () => {
    const user = userEvent.setup();
    renderLayout();

    const activeSchoolLink = screen.getByRole('link', { name: 'View schools' });
    expect(activeSchoolLink).toHaveAttribute('aria-current', 'page');
    expect(activeSchoolLink.querySelector('span[aria-hidden="true"]')).toHaveClass(
      'z-10',
      'size-3',
      'bg-linear-to-r',
      'from-cyan-400',
      'via-purple-500',
      'to-coral-500',
    );
    expect(screen.getByRole('link', { name: 'Schools' })).not.toHaveAttribute('aria-current');

    await user.click(screen.getByRole('link', { name: 'Add school' }));

    expect(await screen.findByRole('heading', { name: 'Add school page' })).toBeInTheDocument();
    expect(screen.getByRole('main', { name: 'Admin portal' })).toHaveFocus();
    expect(screen.getByRole('link', { name: 'Add school' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: 'View schools' })).not.toHaveAttribute('aria-current');
  });

  it('opens a modal mobile drawer, traps focus, and restores focus and scrolling on Escape', async () => {
    const user = userEvent.setup();
    renderLayout();

    const menuButton = screen.getByRole('button', { name: 'Open navigation menu' });
    await user.click(menuButton);

    const drawer = screen.getByRole('dialog', { name: 'Admin navigation' });
    expect(drawer).toHaveAttribute('aria-modal', 'true');
    expect(menuButton).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById('admin-content')).toHaveAttribute('inert');
    expect(document.body).toHaveStyle({ overflow: 'hidden' });
    expect(screen.getByRole('button', { name: 'Close menu' })).toHaveFocus();

    const focusable = drawer.querySelectorAll<HTMLElement>('a[href], button:not([disabled])');
    expect(focusable.length).toBeGreaterThan(0);
    const first = focusable.item(0);
    const last = focusable.item(focusable.length - 1);
    last.focus();
    await user.tab();
    expect(first).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    expect(menuButton).toHaveFocus();
    expect(screen.getByRole('main', { name: 'Admin portal' })).not.toHaveAttribute('inert');
    expect(document.body).not.toHaveStyle({ overflow: 'hidden' });
  });

  it('keeps the active child visible and lets other navigation groups expand', async () => {
    const user = userEvent.setup();
    renderLayout();

    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    const schoolsToggle = screen.getByRole('button', { name: 'Collapse Schools' });
    expect(schoolsToggle).toBeDisabled();
    expect(schoolsToggle).toHaveAttribute('aria-expanded', 'true');

    await user.click(screen.getByRole('button', { name: 'Expand Teachers' }));

    expect(screen.getByRole('button', { name: 'Collapse Teachers' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByRole('link', { name: 'Add teacher' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Collapse Teachers' }));
    await user.click(screen.getByRole('link', { name: /^Teachers$/ }));

    expect(await screen.findByRole('heading', { name: 'Teachers page' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add teacher' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Collapse Teachers' })).toBeDisabled();
  });

  it('collapses the desktop sidebar to an accessible, colorful icon rail', async () => {
    const user = userEvent.setup();
    renderLayout();

    const accountActions = screen.getByRole('group', { name: 'Admin account actions' });
    const navigationScrollArea = screen
      .getByRole('navigation', { name: 'Admin' })
      .closest('.overflow-y-auto');
    expect(accountActions).toHaveClass('shrink-0');
    expect(navigationScrollArea).not.toContainElement(accountActions);

    await user.click(screen.getByRole('button', { name: 'Collapse sidebar' }));

    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    const activeSchool = screen.getByRole('link', { name: 'Schools' });
    expect(activeSchool).toHaveClass('lg:bg-purple-50', 'lg:rounded-2xl');
    expect(activeSchool.querySelector('span[aria-hidden="true"]')).toHaveClass(
      'lg:size-12',
      'lg:bg-transparent',
      'lg:ring-0',
    );
    expect(screen.getByRole('link', { name: 'Add school' }).closest('ul')).toHaveClass('lg:hidden');
    expect(screen.getByRole('button', { name: 'Collapse Schools' })).toHaveClass('lg:hidden');
    expect(screen.getByRole('link', { name: 'Add school' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Expand sidebar' }));

    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('places the Schools search between the accessible date and profile in the top bar', () => {
    renderLayout();

    const now = new Date();
    const weekday = now.toLocaleDateString('en-GB', { weekday: 'long' });
    const date = screen.getByText(weekday).closest('time');
    const search = screen.getByRole('searchbox', { name: 'Search by name or code' });
    const profile = screen.getByRole('group', { name: 'Alex Admin, admin' });
    const topRow = screen.getByRole('banner').firstElementChild;

    expect(date).toHaveAttribute(
      'aria-label',
      now.toLocaleDateString('en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
    );
    expect(topRow).toContainElement(date);
    expect(topRow).toContainElement(search);
    expect(topRow).toContainElement(profile);
  });

  it('closes the drawer after selecting a route and focuses the new page landmark', async () => {
    const user = userEvent.setup();
    renderLayout();

    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    await user.click(screen.getByRole('link', { name: 'Dashboard' }));

    expect(await screen.findByRole('heading', { name: 'Dashboard page' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Admin navigation' })).not.toBeInTheDocument();
    expect(screen.getByRole('main', { name: 'Admin portal' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Open navigation menu' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('closes the drawer and returns focus to page content when the viewport becomes desktop-sized', async () => {
    const user = userEvent.setup();
    let onBreakpointChange: ((event: MediaQueryListEvent) => void) | undefined;
    const desktopBreakpoint = {
      matches: false,
      media: '(min-width: 64rem)',
      onchange: null,
      addEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
        if (typeof listener === 'function') {
          onBreakpointChange = listener;
        }
      },
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    } satisfies MediaQueryList;
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => desktopBreakpoint),
    );
    renderLayout();

    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    expect(document.getElementById('admin-content')).toHaveAttribute('inert');

    const event = new Event('change');
    Object.defineProperty(event, 'matches', { value: true });
    act(() => {
      onBreakpointChange?.(event as MediaQueryListEvent);
    });

    expect(screen.queryByRole('dialog', { name: 'Admin navigation' })).not.toBeInTheDocument();
    expect(screen.getByRole('main', { name: 'Admin portal' })).toHaveFocus();
    expect(screen.getByRole('main', { name: 'Admin portal' })).not.toHaveAttribute('inert');
    expect(document.body).not.toHaveStyle({ overflow: 'hidden' });
  });
});
