import { render } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { Asset } from '@/features/admin/assets/model/types';
import { AssetPickerDialog } from './AssetPickerDialog';

const { useAssets, useAsset } = vi.hoisted(() => ({ useAssets: vi.fn(), useAsset: vi.fn() }));
vi.mock('@/features/admin/assets/queries', () => ({
  useAssets,
  useAsset,
  useAssetAccess: () => ({ data: undefined }),
}));

beforeEach(() => {
  useAsset.mockReturnValue({ data: { usedIn: { total: 3, items: [] } } });
});

const handout: Asset = {
  id: 'asset-1',
  type: 'PDF',
  title: 'Handout',
  status: 'ACTIVE',
  createdAt: '',
  replacement: null,
  updatedAt: '',
  file: {
    id: 'file-1',
    status: 'READY',
    lastError: null,
    mimeType: 'application/pdf',
    sizeBytes: 2048,
    originalFilename: 'handout.pdf',
  },
};

function renderPicker(items: Asset[] = [handout]) {
  useAssets.mockReturnValue({
    data: { items, page: 1, limit: 24, total: items.length },
    isPending: false,
    error: null,
  });
  const onSelect = vi.fn();
  render(
    <AssetPickerDialog
      assetType="PDF"
      title="Choose a PDF"
      confirmLabel="Use PDF"
      onSelect={onSelect}
      onClose={vi.fn()}
    />,
  );
  return { onSelect };
}

it('asks only for active, ready assets of the block type', () => {
  renderPicker();
  expect(useAssets).toHaveBeenCalledWith(
    expect.objectContaining({
      type: 'PDF',
      status: 'ACTIVE',
      fileStatus: 'READY',
      sort: 'created',
    }),
    { refetchOnWindowFocus: 'always' },
  );
});
