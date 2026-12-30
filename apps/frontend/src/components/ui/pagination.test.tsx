import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Pagination } from './pagination';

it('jumps to a page and marks the current one', async () => {
  const onPageChange = vi.fn();
  render(<Pagination page={6} limit={10} total={120} onPageChange={onPageChange} />);

  expect(screen.getByRole('button', { name: 'Page 6' })).toHaveAttribute('aria-current', 'page');
  expect(screen.queryByRole('button', { name: 'Page 3' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Page 12' }));

  expect(onPageChange).toHaveBeenCalledExactlyOnceWith(12);
});

it('shows no page buttons when everything fits on one page', () => {
  render(<Pagination page={1} limit={10} total={4} onPageChange={vi.fn()} />);

  expect(screen.getByText('Showing 1-4 of 4')).toBeInTheDocument();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});
