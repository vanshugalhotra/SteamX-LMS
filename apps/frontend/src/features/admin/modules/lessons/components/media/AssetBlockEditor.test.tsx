import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { LessonContentAsset, LessonContentBlock } from '../../model/types';

const { useAssetAccessMock } = vi.hoisted(() => ({ useAssetAccessMock: vi.fn() }));

vi.mock('@/features/admin/assets/queries', () => ({
  useAssetAccess: useAssetAccessMock,
}));

vi.mock('@/components/lesson-content/ProtectedPdfViewer', () => ({
  ProtectedPdfViewer: ({ reference, title }: { reference: { assetId: string }; title: string }) => (
    <div role="region" aria-label={title} data-asset-id={reference.assetId} />
  ),
}));

import { AssetBlockEditor } from './AssetBlockEditor';

const readyAsset = (type: 'IMAGE' | 'VIDEO'): LessonContentAsset => ({
  id: `asset-${type.toLowerCase()}`,
  type,
  title: `${type} lesson asset`,
  status: 'ACTIVE',
  file: {
    status: 'READY',
    mimeType: type === 'IMAGE' ? 'image/png' : 'video/mp4',
    sizeBytes: 1024,
    originalFilename: `lesson.${type === 'IMAGE' ? 'png' : 'mp4'}`,
    lastError: null,
  },
});

function renderAsset(type: 'IMAGE' | 'VIDEO') {
  const asset = readyAsset(type);
  const block: LessonContentBlock = {
    id: 'block-1',
    type,
    assetId: asset.id,
    content: {},
  };
  const view = render(
    <AssetBlockEditor
      block={block}
      asset={asset}
      invalid={false}
      disabled={false}
      onPick={vi.fn()}
      onFieldChange={vi.fn()}
    />,
  );
  return { ...view, asset };
}

beforeEach(() => {
  useAssetAccessMock.mockReset();
  useAssetAccessMock.mockReturnValue({
    data: { url: 'https://example.test/preview' },
    isPending: false,
    isError: false,
    isFetching: false,
    error: null,
    refetch: vi.fn(),
  });
});

it('frames the image at its real shape and offers a retry when it fails to load', () => {
  const { container } = renderAsset('IMAGE');
  const frame = screen.getByRole('button', { name: 'Enlarge image: IMAGE lesson asset' });
  const image = container.querySelector('img');
  if (!image) throw new Error('Expected an image preview');
  Object.defineProperty(image, 'naturalWidth', { value: 900 });
  Object.defineProperty(image, 'naturalHeight', { value: 1400 });

  fireEvent.load(image);

  expect(frame.style.getPropertyValue('--nw')).toBe('900px');
  expect(Number(frame.style.getPropertyValue('--r'))).toBeCloseTo(900 / 1400);
  expect(screen.getByRole('radiogroup', { name: 'Size' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Replace image' })).toBeInTheDocument();
  fireEvent.error(image);
  expect(container.querySelector('img')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Retry preview' })).toBeInTheDocument();
});

it('shows the video frame with its file card and detected shape', () => {
  const { container } = renderAsset('VIDEO');
  const video = container.querySelector('video');
  if (!video) throw new Error('Expected a video preview');
  expect(video).toHaveAttribute('preload', 'metadata');
  expect(video).toHaveProperty('muted', true);
  Object.defineProperty(video, 'videoWidth', { value: 1280 });
  Object.defineProperty(video, 'videoHeight', { value: 720 });

  fireEvent.loadedMetadata(video);

  expect(screen.getByText('Video · 1 KB · 16:9')).toBeInTheDocument();
  fireEvent.error(video);
  expect(container.querySelector('video')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Retry preview' })).toBeInTheDocument();
});

it('asks for a file with the type-specific message when the block is invalid', () => {
  render(
    <AssetBlockEditor
      block={{ id: 'block-empty', type: 'PDF', content: {} }}
      asset={undefined}
      invalid
      disabled={false}
      onPick={vi.fn()}
      onFieldChange={vi.fn()}
    />,
  );
  expect(screen.getByText('No PDF chosen')).toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('Choose a PDF to save this block.');
});

it('opens and closes the protected PDF preview on demand', async () => {
  const asset: LessonContentAsset = {
    id: 'asset-pdf',
    type: 'PDF',
    title: 'PDF lesson asset',
    status: 'ACTIVE',
    file: {
      status: 'READY',
      mimeType: 'application/pdf',
      sizeBytes: 1024,
      originalFilename: 'lesson.pdf',
      lastError: null,
    },
  };
  const block: LessonContentBlock = {
    id: 'block-pdf',
    type: 'PDF',
    assetId: asset.id,
    content: {},
  };

  render(
    <AssetBlockEditor
      block={block}
      asset={asset}
      invalid={false}
      disabled={false}
      onPick={vi.fn()}
      onFieldChange={vi.fn()}
    />,
  );

  const openButton = screen.getByRole('button', { name: 'Open' });
  expect(openButton).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('region', { name: asset.title })).not.toBeInTheDocument();

  fireEvent.click(openButton);
  expect(await screen.findByRole('region', { name: asset.title })).toHaveAttribute(
    'data-asset-id',
    asset.id,
  );
  expect(screen.getByRole('button', { name: 'Close' })).toHaveAttribute('aria-expanded', 'true');

  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(screen.queryByRole('region', { name: asset.title })).not.toBeInTheDocument();
});
