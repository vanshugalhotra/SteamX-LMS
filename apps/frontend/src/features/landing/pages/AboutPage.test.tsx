import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { AboutPage } from './AboutPage';

describe('AboutPage', () => {
  it('renders the main About STEAMX sections', () => {
    render(
      <MemoryRouter>
        <AboutPage />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', {
        name: 'The Future Needs More Than Technology.',
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'What We Believe' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'What We Do' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Learning Beyond the Classroom' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Our Vision' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Get in touch' })).toHaveAttribute(
      'href',
      '/contact',
    );
  });
});
