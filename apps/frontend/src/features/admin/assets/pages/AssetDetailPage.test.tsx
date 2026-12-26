import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { TestRouter } from '@/test/TestRouter';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';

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

  it('shows a loading state while the detail request is pending', () => {
    fetchAsset.mockReturnValue(new Promise(() => undefined));

    renderPage();

    expect(screen.getByRole('status', { name: 'Loading asset' })).toBeInTheDocument();
  });

  it('shows a specific not-found message', async () => {
    fetchAsset.mockRejectedValue(new ApiError(404, 'Not found', { code: 'NOT_FOUND' }));

    renderPage();

    expect(await screen.findByText('Asset not found')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });

  it('renders the detail view after a successful response', async () => {
    fetchAsset.mockResolvedValue({
      id: 'asset-1',
      type: 'IMAGE',
      title: 'Diagram',
      status: 'ACTIVE',
      createdAt: '2026-11-01T00:00:00.000Z',
      updatedAt: '2026-11-01T00:00:00.000Z',
      file: null,
      usedIn: { total: 0, items: [] },
    });

    renderPage();

    expect(await screen.findByText('Asset details: asset-1')).toBeInTheDocument();
  });

  it('links back to the list view the admin came from', async () => {
    fetchAsset.mockResolvedValue(asset);
    renderPage({ from: '/steamx/admin/assets?type=PDF&page=2' });
    expect(await screen.findByRole('link')).toHaveAttribute(
      'href',
      '/steamx/admin/assets?type=PDF&page=2',
    );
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
