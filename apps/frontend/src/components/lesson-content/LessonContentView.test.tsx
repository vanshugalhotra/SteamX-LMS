import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { fetchStudentLessonAssetAccess } from '@/features/student/api/api';
import { ApiError } from '@/lib/api-client';
import { LessonContentView } from './LessonContentView';

vi.mock('@/features/student/api/api', () => ({
  fetchStudentLessonAssetAccess: vi.fn(),
}));

type HlsCallback = (event: string, data?: { fatal: boolean; response?: { code: number } }) => void;

const hlsInstances: FakeHls[] = [];

class FakeHls {
  static Events = { MANIFEST_PARSED: 'manifestParsed', ERROR: 'error' };
  static isSupported = vi.fn(() => true);

  readonly options: { xhrSetup: (xhr: XMLHttpRequest) => void };
  readonly levels = [
    { height: 0, url: ['https://example.test/index_1080p.m3u8'] },
    { height: 0, url: ['https://example.test/index_720p.m3u8'] },
    { height: 0, url: ['https://example.test/index_480p.m3u8'] },
    { height: 0, url: ['https://example.test/index_360p.m3u8'] },
  ];
  readonly handlers = new Map<string, HlsCallback>();
  readonly attachMedia = vi.fn();
  readonly loadSource = vi.fn();
  readonly destroy = vi.fn();
  currentLevel = -1;

  constructor(options: { xhrSetup: (xhr: XMLHttpRequest) => void }) {
    this.options = options;
    hlsInstances.push(this);
  }

  on(event: string, callback: HlsCallback) {
    this.handlers.set(event, callback);
  }

  emit(event: string, data?: { fatal: boolean; response?: { code: number } }) {
    this.handlers.get(event)?.(event, data);
  }
}

vi.mock('hls.js', () => ({ default: FakeHls }));

vi.mock('./ProtectedPdfViewer', () => ({
  ProtectedPdfViewer: ({ title }: { title: string }) => (
    <div data-testid="protected-pdf-viewer">{title}</div>
  ),
}));

const readyAsset = {
  id: 'asset-1',
  title: 'Ultrasonic diagram',
  status: 'ACTIVE',
  file: { status: 'READY' },
};
const readyAccess = {
  data: {
    url: 'https://example.test/asset',
    viewer: { name: 'Taylor Student', steamxId: 'STU-001', schoolName: 'North High' },
  },
  isPending: false,
  isError: false,
  isFetching: false,
  error: null,
  refetch: vi.fn(),
};

it('renders read-only rich text with safe links', async () => {
  render(
    <LessonContentView
      blocks={[
        {
          id: 'text',
          type: 'RICH_TEXT',
          content: {
            doc: {
              type: 'doc',
              content: [
                {
                  type: 'paragraph',
                  content: [
                    {
                      type: 'text',
                      text: 'Reference',
                      marks: [{ type: 'link', attrs: { href: 'https://example.test' } }],
                    },
                  ],
                },
              ],
            },
          },
        },
      ]}
      assets={{}}
      useAssetUrl={() => readyAccess}
    />,
  );
  const link = await screen.findByRole('link', { name: 'Reference' });
  expect(link).toHaveAttribute('target', '_blank');
  expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  expect(screen.getByLabelText('Lesson text')).toHaveAttribute('contenteditable', 'false');
});

it('blocks right-click and dragging on lesson images, but not on their captions', async () => {
  const user = userEvent.setup();
  render(
    <LessonContentView
      blocks={[
        {
          id: 'image',
          type: 'IMAGE',
          assetId: readyAsset.id,
          content: { alt: 'Sensor', caption: 'Sensor overview' },
        },
      ]}
      assets={{ [readyAsset.id]: readyAsset }}
      useAssetUrl={() => readyAccess}
    />,
  );

  const thumbnail = screen.getByAltText('Sensor');
  // fireEvent returns false when the default action was prevented.
  expect(fireEvent.contextMenu(thumbnail)).toBe(false);
  expect(thumbnail).toHaveAttribute('draggable', 'false');
  expect(fireEvent.contextMenu(screen.getByText('Sensor overview'))).toBe(true);

  await user.click(screen.getByRole('button', { name: /^Enlarge image/ }));
  const enlarged = screen.getAllByAltText('Sensor')[1];
  expect(fireEvent.contextMenu(enlarged)).toBe(false);
  expect(enlarged).toHaveAttribute('draggable', 'false');
});

it('shows access ended when the protected video access expires', async () => {
  vi.mocked(fetchStudentLessonAssetAccess).mockRejectedValueOnce(
    new ApiError(403, 'Access ended', { code: 'SUBSCRIPTION_EXPIRED' }),
  );
  render(
    <LessonContentView
      blocks={[{ id: 'video', type: 'VIDEO', assetId: readyAsset.id, content: {} }]}
      assets={{ [readyAsset.id]: readyAsset }}
      useAssetUrl={() => readyAccess}
      lessonReference={{ deliveryId: 'delivery-1', lessonId: 'lesson-1' }}
    />,
  );
  expect(await screen.findByText(/Access to this course has ended/)).toBeInTheDocument();
});

it('uses credentialed HLS requests and offers configured renditions', async () => {
  const user = userEvent.setup();
  const load = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  const canPlayType = vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('maybe');
  const previousInstanceCount = hlsInstances.length;
  vi.mocked(fetchStudentLessonAssetAccess).mockResolvedValueOnce({
    url: 'https://example.test/lesson/video/hls/manifest',
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    type: 'VIDEO',
    mimeType: 'application/x-mpegURL; charset=utf-8',
    viewer: {
      name: 'Taylor Student',
      steamxId: 'STU-001',
      schoolName: 'North High',
      issuedAt: new Date().toISOString(),
    },
  });
  const { unmount } = render(
    <LessonContentView
      blocks={[{ id: 'video', type: 'VIDEO', assetId: readyAsset.id, content: {} }]}
      assets={{ [readyAsset.id]: readyAsset }}
      useAssetUrl={() => readyAccess}
      lessonReference={{ deliveryId: 'delivery-1', lessonId: 'lesson-1' }}
    />,
  );
  const video = await screen.findByLabelText(readyAsset.title);
  await waitFor(() => {
    expect(hlsInstances).toHaveLength(previousInstanceCount + 1);
  });
  const hls = hlsInstances[previousInstanceCount];
  expect(hls.loadSource).toHaveBeenCalledWith('https://example.test/lesson/video/hls/manifest');
  expect(hls.attachMedia).toHaveBeenCalledWith(video);
  const request = new XMLHttpRequest();
  hls.options.xhrSetup(request);
  expect(request.withCredentials).toBe(true);

  hls.emit(FakeHls.Events.MANIFEST_PARSED);
  const quality = await screen.findByRole('combobox', { name: 'Video quality' });
  expect(quality).toHaveDisplayValue('Auto');
  expect(screen.getByRole('option', { name: '1080p' })).toBeInTheDocument();
  expect(screen.getByRole('option', { name: '720p' })).toBeInTheDocument();
  expect(screen.getByRole('option', { name: '480p' })).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: '360p' })).not.toBeInTheDocument();
  await user.selectOptions(quality, '1');
  expect(hls.currentLevel).toBe(1);

  unmount();
  expect(hls.destroy).toHaveBeenCalledOnce();
  expect(video).not.toHaveAttribute('src');
  load.mockRestore();
  pause.mockRestore();
  canPlayType.mockRestore();
});

it('loads the protected PDF viewer without requesting a cached lesson URL', async () => {
  const useAssetUrl = vi.fn(() => readyAccess);
  const { container } = render(
    <LessonContentView
      blocks={[
        {
          id: 'pdf',
          type: 'PDF',
          assetId: readyAsset.id,
          content: { caption: 'Read this handout' },
        },
      ]}
      assets={{ [readyAsset.id]: readyAsset }}
      useAssetUrl={useAssetUrl}
    />,
  );
  expect(await screen.findByTestId('protected-pdf-viewer')).toHaveTextContent(readyAsset.title);
  expect(useAssetUrl).toHaveBeenCalledWith('');
  expect(container.querySelector('iframe, embed, object, a[href]')).not.toBeInTheDocument();
  expect(screen.getByText(readyAsset.title)).toBeInTheDocument();
  expect(screen.getByText('Read this handout')).toBeInTheDocument();
});

it('asks for a fresh image link once when an image fails, then shows the alert', async () => {
  const refetch = vi.fn().mockResolvedValue({ data: { url: 'https://example.test/asset-new' } });
  const view = (url: string) => (
    <LessonContentView
      blocks={[{ id: 'image', type: 'IMAGE', assetId: readyAsset.id, content: { alt: 'Sensor' } }]}
      assets={{ [readyAsset.id]: readyAsset }}
      useAssetUrl={() => ({ ...readyAccess, data: { url }, refetch })}
    />
  );
  const { rerender } = render(view('https://example.test/asset-old'));

  fireEvent.error(screen.getByAltText('Sensor'));
  expect(refetch).toHaveBeenCalledOnce();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();

  rerender(view('https://example.test/asset-new'));
  fireEvent.error(screen.getByAltText('Sensor'));
  expect(refetch).toHaveBeenCalledOnce();
  expect(await screen.findByRole('alert')).toHaveTextContent("This picture couldn't load.");
});
