import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { AssetDetail } from '../model/types';
import { AssetPreview } from './AssetPreview';

const { fetchAssetAccess } = vi.hoisted(() => ({ fetchAssetAccess: vi.fn() }));

vi.mock('../api/api', () => ({ fetchAssetAccess }));
vi.mock('@/components/lesson-content/ProtectedPdfViewer', () => ({
  ProtectedPdfViewer: ({ title }: { title: string }) => (
    <div data-testid="protected-pdf-viewer">{title}</div>
  ),
}));

const file = {
  id: 'file-1',
  assetId: 'asset-1',
  status: 'READY',
  originalFilename: 'handout.pdf',
  mimeType: 'application/pdf',
  sizeBytes: 1024,
  lastError: null,
  createdAt: '',
  updatedAt: '',
} satisfies AssetDetail['file'];

function preview(queryClient: QueryClient, type: 'PDF' | 'IMAGE', fileId: string) {
  return (
    <QueryClientProvider client={queryClient}>
      <AssetPreview
        uploading={false}
        asset={{ id: 'asset-1', type, title: 'Course handout', file: { ...file, id: fileId } }}
      />
    </QueryClientProvider>
  );
}

it('uses the protected viewer without requesting a cached PDF URL', async () => {
  const { container } = render(preview(new QueryClient(), 'PDF', 'file-1'));

  expect(await screen.findByTestId('protected-pdf-viewer')).toHaveTextContent('Course handout');
  expect(fetchAssetAccess).not.toHaveBeenCalled();
  expect(container.querySelector('iframe, embed, object, a[href]')).not.toBeInTheDocument();
});

it('asks for a new link when the live file changes', async () => {
  fetchAssetAccess
    .mockResolvedValueOnce({ url: 'https://example.test/old' })
    .mockResolvedValueOnce({ url: 'https://example.test/new' });
  const queryClient = new QueryClient();
  const { rerender } = render(preview(queryClient, 'IMAGE', 'file-1'));
  const image = await screen.findByRole('img', { name: 'Course handout' });
  expect(image).toHaveAttribute('src', 'https://example.test/old');

  rerender(preview(queryClient, 'IMAGE', 'file-2'));

  await waitFor(() => {
    expect(screen.getByRole('img', { name: 'Course handout' })).toHaveAttribute(
      'src',
      'https://example.test/new',
    );
  });
});
