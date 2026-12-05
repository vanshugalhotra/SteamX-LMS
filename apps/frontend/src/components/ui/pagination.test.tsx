import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Pagination } from './pagination';

describe('Pagination', () => {
  it('keeps the page counter on one line in narrow layouts', () => {
    render(<Pagination page={1} limit={10} total={2} onPageChange={vi.fn()} />);

    expect(screen.getByText('1 / 1')).toHaveClass('shrink-0', 'whitespace-nowrap');
  });
});
