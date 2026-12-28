import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { AssetDetail } from '../model/types';
import { AssetInfoCards } from './AssetInfoCards';

it('gives each label before its value', () => {
  const asset = {
    type: 'PDF',
    createdAt: '2026-12-01T00:00:00.000Z',
    file: null,
    usedIn: { total: 7 },
  } as AssetDetail;
  render(<AssetInfoCards asset={asset} />);
  const label = screen.getByText('Lessons using it');
  expect(label.compareDocumentPosition(screen.getByText('7'))).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  );
});
