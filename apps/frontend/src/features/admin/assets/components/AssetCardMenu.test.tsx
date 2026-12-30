import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { TestRouter } from '@/test/TestRouter';
import type { Asset } from '../model/types';

const { toggleStatus } = vi.hoisted(() => ({ toggleStatus: vi.fn() }));

vi.mock('../hooks/use-asset-actions', () => ({
  useToggleAssetStatus: () => ({ toggleStatus, statusPendingId: null }),
}));

vi.mock('../queries', () => ({
  useAsset: (id: string) => ({ data: id ? { usedIn: { total: 3, items: [] } } : undefined }),
}));

import { AssetCardMenu } from './AssetCardMenu';

const asset: Asset = {
  id: 'asset-1',
  type: 'IMAGE',
  title: 'Diagram',
  status: 'ACTIVE',
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
  file: null,
  replacement: null,
};

it('archives an asset only after confirmation', async () => {
  const user = userEvent.setup();
  render(<AssetCardMenu asset={asset} />, { wrapper: TestRouter });

  await user.click(screen.getByRole('button', { name: 'Actions for Diagram' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Archive' }));
  const dialog = await screen.findByRole('dialog', { name: 'Archive “Diagram”?' });
  expect(within(dialog).getByText(/Used in 3 lessons/)).toBeInTheDocument();
  expect(toggleStatus).not.toHaveBeenCalled();
  await user.click(within(dialog).getByRole('button', { name: 'Archive asset' }));

  expect(toggleStatus).toHaveBeenCalledWith(asset);
});
