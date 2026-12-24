import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RootError } from './route-fallbacks';

function renderLoadFailure(error: Error) {
  const router = createMemoryRouter([
    { path: '/', lazy: () => Promise.reject(error), errorElement: <RootError /> },
  ]);
  render(<RouterProvider router={router} />);
}

describe('RootError', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    'Failed to fetch dynamically imported module: https://app/x.js',
    'error loading dynamically imported module: https://app/x.js',
    'Importing a module script failed.',
  ])('says the page could not load for "%s"', async (message) => {
    renderLoadFailure(new TypeError(message));

    expect(
      await screen.findByRole('heading', { name: "We couldn't load this page" }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('points to the connection when the page could not load offline', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    renderLoadFailure(new TypeError('Failed to fetch dynamically imported module: /x.js'));

    expect(await screen.findByText(/Check your internet connection/)).toBeInTheDocument();
  });

  it('never shows the text of a render crash', async () => {
    renderLoadFailure(new Error('x is not a function'));

    expect(
      await screen.findByRole('heading', { name: 'Something went wrong' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/x is not a function/)).not.toBeInTheDocument();
  });
});
