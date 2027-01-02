import { render, screen } from '@testing-library/react';
import { Suspense } from 'react';
import { expect, it, vi } from 'vitest';
import { LazyProtectedPdfViewer, LazyProtectedVideoPlayer } from './lazy-viewers';

// What the browser reports after a deploy removed the old files.
vi.mock('./ProtectedPdfViewer', () => {
  throw new TypeError('Failed to fetch dynamically imported module');
});
vi.mock('./ProtectedVideoPlayer', () => {
  throw new TypeError('Failed to fetch dynamically imported module');
});

it.each([
  ['PDF', LazyProtectedPdfViewer],
  ['video', LazyProtectedVideoPlayer],
])('keeps unsaved text on the page when the %s viewer fails to load', async (_, Viewer) => {
  render(
    <>
      <input aria-label="Caption" defaultValue="Unsaved caption" />
      <Suspense fallback="Loading">
        <Viewer reference={{ kind: 'asset', assetId: 'asset-1' }} title="Robotics" />
      </Suspense>
    </>,
  );

  expect(await screen.findByRole('alert')).toHaveTextContent('reload the page');
  expect(screen.getByLabelText('Caption')).toHaveValue('Unsaved caption');
});
