import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TestRouter } from '@/test/TestRouter';
import { DataTable } from './data-table';

describe('DataTable', () => {
  it('opens the record from the first column and leaves other cells alone', () => {
    render(
      <DataTable
        columns={[
          { key: 'name', header: 'Name', cell: (row) => row.name },
          {
            key: 'actions',
            header: 'Actions',
            interactive: true,
            cell: () => <button type="button">Copy ID</button>,
          },
        ]}
        rows={[{ id: 'a', name: 'Alex' }]}
        getRowId={(row) => row.id}
        getRowLink={(row) => `/people/${row.id}`}
        isPending={false}
        isError={false}
        onRetry={vi.fn()}
        emptyMessage="No people yet"
        errorMessage="Could not load"
      />,
      { wrapper: TestRouter },
    );

    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Alex' })).toHaveAttribute('href', '/people/a');
    expect(screen.getByRole('button', { name: 'Copy ID' }).closest('a')).toBeNull();
  });
});
