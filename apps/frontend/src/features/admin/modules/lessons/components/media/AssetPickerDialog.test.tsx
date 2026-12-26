import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
  render(<AssetPickerDialog assetType="PDF" label="PDF" onSelect={onSelect} onClose={vi.fn()} />);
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

it('returns the chosen asset and shows its details', async () => {
  const user = userEvent.setup();
  const { onSelect } = renderPicker();
  const confirm = screen.getByRole('button', { name: 'Use PDF' });
  expect(confirm).toBeDisabled();
  await user.click(screen.getByRole('button', { name: /Handout/ }));
  expect(screen.getByText('Used in 3 lessons')).toBeInTheDocument();
  await user.click(confirm);
  expect(onSelect).toHaveBeenCalledWith(handout);
});

it('uses a file on double-click', async () => {
  const user = userEvent.setup();
  const { onSelect } = renderPicker();
  await user.dblClick(screen.getByRole('button', { name: /Handout/ }));
  expect(onSelect).toHaveBeenCalledExactlyOnceWith(handout);
});

it('uses the focused file on Enter', async () => {
  const user = userEvent.setup();
  const { onSelect } = renderPicker();
  screen.getByRole('button', { name: /Handout/ }).focus();
  await user.keyboard('{Enter}');
  expect(onSelect).toHaveBeenCalledExactlyOnceWith(handout);
});

it('explains when nothing matches and links to the upload page', () => {
  renderPicker([]);
  expect(screen.getByText(/No matching files/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Upload a file' })).toHaveAttribute(
    'href',
    '/steamx/admin/assets/upload',
  );
});
