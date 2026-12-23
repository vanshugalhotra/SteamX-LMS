import { render, screen } from '@testing-library/react';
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

  it('stays on a page that exists', () => {
    expect(renderResults(3)).not.toHaveBeenCalled();
  });
});
