import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ListResults } from './ListResults';

function renderResults(page: number, isRefreshing = false) {
  const onPageChange = vi.fn();
  render(
    <ListResults
      data={{ page, limit: 10, total: 25 }}
      isRefreshing={isRefreshing}
      onPageChange={onPageChange}
    >
      <p>Rows</p>
    </ListResults>,
  );
  return onPageChange;
}

describe('ListResults', () => {
  it('marks rows of the previous request as busy', () => {
    renderResults(1, true);

    expect(screen.getByText('Rows').parentElement).toHaveAttribute('aria-busy', 'true');
  });

  it('moves to the last page when the URL points past the end', () => {
    expect(renderResults(9)).toHaveBeenCalledWith(3, { replace: true });
  });

  it('moves the focus to the list after a page change', async () => {
    const user = userEvent.setup();
    render(
      <ListResults
        label="Schools"
        data={{ page: 1, limit: 10, total: 25 }}
        isRefreshing={false}
        onPageChange={vi.fn()}
      >
        <p>Rows</p>
      </ListResults>,
    );
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('region', { name: 'Schools' })).toHaveFocus();
  });

  it('announces a search without results', () => {
    render(
      <ListResults
        data={{ page: 1, limit: 10, total: 0 }}
        isRefreshing={false}
        onPageChange={vi.fn()}
      >
        <p>Rows</p>
      </ListResults>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('No results');
  });

  it('stays on a page that exists', () => {
    expect(renderResults(3)).not.toHaveBeenCalled();
  });
});
