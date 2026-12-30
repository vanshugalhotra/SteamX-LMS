import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { TestRouter } from '@/test/TestRouter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';

const { fetchAsset, updateAsset, updateAssetStatus, deleteAsset, toastSuccess, toastError } =
  vi.hoisted(() => ({
    fetchAsset: vi.fn(),
    updateAsset: vi.fn(),
    updateAssetStatus: vi.fn(),
    deleteAsset: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
  }));

vi.mock('sonner', () => ({
  toast: { success: toastSuccess, error: toastError },
}));

vi.mock('../api/api', () => ({
  fetchAsset,
  updateAsset,
  updateAssetStatus,
  deleteAsset,
}));

import { useAsset } from '../queries';
import { useDeleteAssetAction, useToggleAssetStatus } from './use-asset-actions';

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <TestRouter>{children}</TestRouter>
      </QueryClientProvider>
    );
  };
}

describe('asset action hooks', () => {
  beforeEach(() => {
    updateAsset.mockReset();
    updateAssetStatus.mockReset();
    deleteAsset.mockReset();
    toastSuccess.mockReset();
    toastError.mockReset();
  });

  it('reports a failed change even when another one was started after it', async () => {
    let failFirst: (error: Error) => void = () => undefined;
    updateAssetStatus
      .mockReturnValueOnce(
        new Promise((_, reject) => {
          failFirst = reject;
        }),
      )
      .mockResolvedValueOnce({});
    const { result } = renderHook(() => useToggleAssetStatus(), { wrapper: createWrapper() });

    act(() => {
      void result.current.toggleStatus({ id: 'asset-1', status: 'ACTIVE' });
    });
    act(() => {
      void result.current.toggleStatus({ id: 'asset-2', status: 'ACTIVE' });
    });
    failFirst(new ApiError(500, 'Broken'));

    await waitFor(() => {
      expect(toastError).toHaveBeenCalledOnce();
    });
  });

  it('reloads the asset when a delete is refused', async () => {
    const asset = { file: null, replacement: null };
    fetchAsset
      .mockResolvedValueOnce({ ...asset, usedIn: { total: 0 } })
      .mockResolvedValue({ ...asset, usedIn: { total: 1 } });
    deleteAsset.mockRejectedValue(new ApiError(409, 'In use', { code: 'RESOURCE_IN_USE' }));
    const { result } = renderHook(
      () => ({ detail: useAsset('asset-1'), action: useDeleteAssetAction() }),
      { wrapper: createWrapper() },
    );
    await waitFor(() => {
      expect(result.current.detail.data?.usedIn.total).toBe(0);
    });

    await act(async () => {
      await result.current.action.removeAsset('asset-1');
    });

    await waitFor(() => {
      expect(result.current.detail.data?.usedIn.total).toBe(1);
    });
  });
});
