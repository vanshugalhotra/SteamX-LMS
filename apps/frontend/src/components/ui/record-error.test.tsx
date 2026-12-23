import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { TestRouter } from '@/test/TestRouter';
import { RecordError } from './record-error';

function renderError(error: unknown, onRetry = vi.fn()) {
  render(
    <RecordError
      resource="School"
      error={error}
      backTo="/schools"
      backLabel="Back to schools"
      onRetry={onRetry}
    />,
    { wrapper: TestRouter },
  );
  return onRetry;
}

describe('RecordError', () => {
  it.each([
    ['a missing record', new ApiError(404, 'Not found')],
    ['a malformed id', new ApiError(400, 'Bad request')],
    ['a record of another kind', null],
  ])('shows not found with a way back for %s', (_case, error) => {
    renderError(error);

    expect(screen.getByText('School not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to schools' })).toHaveAttribute(
      'href',
      '/schools',
    );
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });

  it('offers a retry when loading failed', async () => {
    const onRetry = renderError(new ApiError(500, 'Server error'));

    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(onRetry).toHaveBeenCalledOnce();
    expect(screen.queryByText('School not found')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to schools' })).toBeInTheDocument();
  });
});
