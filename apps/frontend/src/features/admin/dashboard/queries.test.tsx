import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { fetchAdminDashboardAttention, fetchAdminDashboardSummary } from './api/api';
import { useAdminDashboardSummary } from './queries';

vi.mock('./api/api', () => ({
  fetchAdminDashboardAttention: vi.fn(),
  fetchAdminDashboardSummary: vi.fn(),
}));

function SummaryQueryProbe() {
  const query = useAdminDashboardSummary();
  if (query.isPending) return <p>Loading summary</p>;
  if (query.isError) return <p>Summary failed</p>;
  return <p>{query.data.activeStudents} active students</p>;
}

describe('admin dashboard queries', () => {
  beforeEach(() => {
    vi.mocked(fetchAdminDashboardAttention).mockReset();
    vi.mocked(fetchAdminDashboardSummary).mockReset();
  });

  it('does not automatically retry unauthorized summary requests', async () => {
    vi.mocked(fetchAdminDashboardSummary).mockRejectedValue(new ApiError(401, 'Unauthorized'));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={client}>
        <SummaryQueryProbe />
      </QueryClientProvider>,
    );

    await waitFor(() => expect(screen.getByText('Summary failed')).toBeInTheDocument());
    expect(fetchAdminDashboardSummary).toHaveBeenCalledOnce();
    client.clear();
  });
});
