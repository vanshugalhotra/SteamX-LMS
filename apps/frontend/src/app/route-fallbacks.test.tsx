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

  it('never shows the text of a render crash', async () => {
    renderLoadFailure(new Error('x is not a function'));

    expect(
      await screen.findByRole('heading', { name: 'Something went wrong' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/x is not a function/)).not.toBeInTheDocument();
  });
});
