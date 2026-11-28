import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { LandingNavbar } from './LandingNavbar';

describe('LandingNavbar', () => {
  it('provides About Us, Log in and Contact Us navigation', () => {
    render(
      <MemoryRouter>
        <LandingNavbar />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: 'SteamX home' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'About Us' })).toHaveAttribute('href', '/about');
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Contact Us' })).toHaveAttribute(
      'href',
      '/contact',
    );
  });
});
