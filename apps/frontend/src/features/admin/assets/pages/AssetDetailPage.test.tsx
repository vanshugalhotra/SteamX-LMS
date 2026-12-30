import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { TestRouter } from '@/test/TestRouter';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { fetchAsset } = vi.hoisted(() => ({ fetchAsset: vi.fn() }));

vi.mock('../api/api', () => ({ fetchAsset }));
vi.mock('../components/AssetDetailView', () => ({
  AssetDetailView: ({ asset, backTo }: { asset: { id: string }; backTo: string }) => (
    <a href={backTo}>Asset details: {asset.id}</a>
  ),
}));

import { AssetDetailPage } from './AssetDetailPage';

const asset = {
  id: 'asset-1',
  type: 'VIDEO',
  title: 'Robot arm',
  status: 'ACTIVE',
  file: { status: 'PROCESSING' },
  replacement: null,
  usedIn: { total: 0, items: [] },
};

function renderPage(state?: unknown) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <TestRouter initialEntries={[{ pathname: '/assets/asset-1', state }]}>
        <Routes>
          <Route path="/assets/:id" element={<AssetDetailPage />} />
        </Routes>
      </TestRouter>
    </QueryClientProvider>,
  );
}

describe('AssetDetailPage', () => {
  beforeEach(() => {
    fetchAsset.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('refreshes while processing, survives a failed refresh, then stops', async () => {
    vi.useFakeTimers();
    const wait = (ms: number) =>
      act(async () => {
        await vi.advanceTimersByTimeAsync(ms);
      });
    fetchAsset
      .mockResolvedValueOnce(asset)
      .mockRejectedValueOnce(new Error('Network unavailable'))
      .mockResolvedValue({ ...asset, file: { status: 'READY' } });
    renderPage();
    await wait(100);
    await wait(15_000);
    expect(fetchAsset).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Asset details: asset-1')).toBeInTheDocument();
    await wait(15_000);
    expect(fetchAsset).toHaveBeenCalledTimes(3);
    await wait(60_000);
    expect(fetchAsset).toHaveBeenCalledTimes(3);
  });
});
