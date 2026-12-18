import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { TeacherSidebar } from './TeacherSidebar';

vi.mock('@/components/Logo', () => ({ Logo: () => <span>SteamX</span> }));
vi.mock('@/components/PortalSidebarAccount', () => ({
  PortalSidebarAccount: () => null,
}));
vi.mock('@/features/auth/components/LogoutButton', () => ({
  LogoutButton: () => null,
}));

function renderSidebar(pathname: string) {
  return render(
    <MemoryRouter initialEntries={[pathname]}>
      <TeacherSidebar />
    </MemoryRouter>,
  );
}

describe('TeacherSidebar', () => {
  it('shows Dashboard as the current page on the teacher dashboard', () => {
    renderSidebar('/steamx/teacher/dashboard');

    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'href',
      '/steamx/teacher/dashboard',
    );
    expect(screen.getByRole('link', { name: 'My Deliveries' })).not.toHaveAttribute('aria-current');
  });

  it('routes My Assignments to the teacher workspace on the deliveries list', () => {
    renderSidebar('/steamx/teacher/deliveries');

    expect(screen.getByRole('link', { name: 'My Assignments' })).toHaveAttribute(
      'href',
      '/steamx/teacher/assignments',
    );
    expect(screen.getByRole('link', { name: 'My Deliveries' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('keeps My Assignments active in a delivery assignment context', () => {
    renderSidebar('/steamx/teacher/deliveries/delivery-1/assignments');

    const assignments = screen.getByRole('link', { name: 'My Assignments' });
    expect(assignments).toHaveAttribute('href', '/steamx/teacher/assignments');
    expect(assignments).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'My Deliveries' })).not.toHaveAttribute('aria-current');
  });

  it('keeps My Deliveries active on a particular delivery page', () => {
    renderSidebar('/steamx/teacher/deliveries/delivery-1');

    expect(screen.getByRole('link', { name: 'My Deliveries' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: 'My Assignments' })).not.toHaveAttribute(
      'aria-current',
    );
  });
});
