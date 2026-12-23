import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestRouter } from '@/test/TestRouter';
import type { Asset } from '../model/types';

const { toggleStatus } = vi.hoisted(() => ({ toggleStatus: vi.fn() }));

vi.mock('../hooks/use-asset-actions', () => ({
  useToggleAssetStatus: () => ({ toggleStatus, statusPendingId: null }),
}));

import { AssetGrid } from './AssetGrid';

const asset: Asset = {
  id: 'asset-1',
  type: 'IMAGE',
  title: 'Diagram',
  status: 'ACTIVE',
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
  file: null,
};

function renderGrid(item: Asset) {
  render(
    <AssetGrid
      data={{ items: [item], page: 1, limit: 12, total: 1 }}
      isPending={false}
      isError={false}
      isRefreshing={false}
      emptyState={null}
      onRetry={vi.fn()}
      onPageChange={vi.fn()}
    />,
    { wrapper: TestRouter },
  );
}

describe('AssetGrid', () => {
  beforeEach(() => {
    toggleStatus.mockReset();
  });

  it('archives an asset only after confirmation', async () => {
    const user = userEvent.setup();
    renderGrid(asset);

    await user.click(screen.getByRole('button', { name: /Archive/ }));
    const dialog = screen.getByRole('dialog', { name: 'Archive “Diagram”?' });
    expect(toggleStatus).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Archive asset' }));

    expect(toggleStatus).toHaveBeenCalledWith(asset);
  });

  it('unarchives without asking, since nothing is lost', async () => {
    const user = userEvent.setup();
    renderGrid({ ...asset, status: 'ARCHIVED' });

    await user.click(screen.getByRole('button', { name: /Unarchive/ }));

    expect(toggleStatus).toHaveBeenCalledOnce();
  });
});
