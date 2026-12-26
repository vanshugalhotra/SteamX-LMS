import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestRouter } from '@/test/TestRouter';
import type { AssetListParams } from '../model/types';

const { fetchAssets } = vi.hoisted(() => ({ fetchAssets: vi.fn() }));
vi.mock('../api/api', () => ({ fetchAssets }));

import { AssetsPage } from './AssetsPage';

function renderPage(url: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <TestRouter initialEntries={[url]}>
        <AssetsPage />
      </TestRouter>
    </QueryClientProvider>,
  );
}

const lastParams = () => fetchAssets.mock.lastCall?.[0] as AssetListParams;

describe('AssetsPage', () => {
  beforeEach(() => {
    fetchAssets.mockReset();
    fetchAssets.mockImplementation((params: AssetListParams) =>
      Promise.resolve({
        items: [],
        page: params.page,
        limit: params.limit,
        total: params.status === 'ARCHIVED' ? 1 : 0,
      }),
    );
  });

  it('points to archived matches when an active search finds nothing', async () => {
    renderPage('/assets?q=robot');
    await userEvent.click(await screen.findByRole('button', { name: '1 match in Archived' }));
    await waitFor(() => {
      expect(lastParams()).toMatchObject({ search: 'robot', status: 'ARCHIVED', limit: 12 });
    });
  });

  it('does not check archived assets without a search', async () => {
    renderPage('/assets');
    expect(await screen.findByText('No assets yet')).toBeInTheDocument();
    expect(fetchAssets).toHaveBeenCalledOnce();
  });

  it('reads the failed filter from the URL and turns it off again', async () => {
    renderPage('/assets?fileStatus=FAILED');
    const chip = await screen.findByRole('button', { name: 'Failed' });
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    expect(lastParams().fileStatus).toBe('FAILED');
    await userEvent.click(chip);
    await waitFor(() => {
      expect(lastParams().fileStatus).toBeUndefined();
    });
  });
});
