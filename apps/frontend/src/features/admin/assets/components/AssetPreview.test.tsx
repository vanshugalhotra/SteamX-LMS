import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { AssetPreview } from './AssetPreview';

const mocks = vi.hoisted(() => ({
  useAssetAccess: vi.fn(),
}));

vi.mock('../queries', () => ({
  useAssetAccess: mocks.useAssetAccess,
}));
vi.mock('@/components/lesson-content/ProtectedPdfViewer', () => ({
  ProtectedPdfViewer: ({ title }: { title: string }) => (
    <div data-testid="protected-pdf-viewer">{title}</div>
  ),
}));

it('uses the protected viewer without requesting a cached PDF URL', async () => {
  mocks.useAssetAccess.mockReturnValue({
    data: undefined,
    isPending: false,
    isError: false,
    isFetching: false,
    error: null,
    refetch: vi.fn(),
  });

  const { container } = render(
    <AssetPreview
      uploading={false}
      asset={{
        id: 'asset-1',
        type: 'PDF',
        title: 'Course handout',
        file: {
          id: 'file-1',
          assetId: 'asset-1',
          status: 'READY',
          originalFilename: 'handout.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1024,
          lastError: null,
          createdAt: '',
          updatedAt: '',
        },
      }}
    />,
  );

  expect(await screen.findByTestId('protected-pdf-viewer')).toHaveTextContent('Course handout');
  expect(mocks.useAssetAccess).toHaveBeenCalledWith('');
  expect(container.querySelector('iframe, embed, object, a[href]')).not.toBeInTheDocument();
});
