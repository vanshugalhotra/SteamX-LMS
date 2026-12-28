import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { expect, it, vi } from 'vitest';
import { TestRouter } from '@/test/TestRouter';
import type { AssetDetail } from '../model/types';
import { AssetDetailView } from './AssetDetailView';

const { renameAsset } = vi.hoisted(() => ({ renameAsset: vi.fn() }));
vi.mock('../hooks/use-asset-actions', () => ({
  useRenameAsset: () => ({ renameAsset, renaming: false }),
  useToggleAssetStatus: () => ({ toggleStatus: vi.fn(), statusPendingId: null }),
  useDeleteAssetAction: () => ({ removeAsset: vi.fn(), deleting: false }),
}));
vi.mock('../hooks/use-asset-upload', () => ({
  useAssetUpload: () => ({ uploading: false, phase: { step: 'idle' } }),
}));
vi.mock('./AssetPreview', () => ({ AssetPreview: () => null }));
vi.mock('./AssetUsageList', () => ({ AssetUsageList: () => null }));
vi.mock('./ReplaceAssetFile', () => ({ ReplaceAssetFile: () => null }));

const asset = {
  id: 'asset-1',
  title: 'Wiring diagram',
  type: 'PDF',
  status: 'ACTIVE',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  file: null,
  usedIn: { total: 0, items: [] },
} as unknown as AssetDetail;

it('puts the focus back on Rename when the form closes', async () => {
  const user = userEvent.setup();
  renameAsset.mockResolvedValue(null);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AssetDetailView asset={asset} backTo="/assets" />
    </QueryClientProvider>,
    { wrapper: TestRouter },
  );

  await user.click(screen.getByRole('button', { name: /Rename/ }));
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.getByRole('button', { name: /Rename/ })).toHaveFocus();

  await user.click(screen.getByRole('button', { name: /Rename/ }));
  await user.type(screen.getByRole('textbox', { name: /Asset title/ }), ' v2');
  await user.click(screen.getByRole('button', { name: 'Save title' }));
  expect(renameAsset).toHaveBeenCalledWith('asset-1', 'Wiring diagram v2');
  expect(screen.getByRole('button', { name: /Rename/ })).toHaveFocus();
});
