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

it('renders accordion and two-column blocks', async () => {
  render(
    <LessonContentView
      blocks={[
        {
          id: 'accordion',
          type: 'ACCORDION',
          content: {
            title: 'Common questions',
            body: {
              format: 'tiptap',
              doc: {
                type: 'doc',
                content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Answers' }] }],
              },
            },
          },
        },
        {
          id: 'columns',
          type: 'TWO_COLUMN',
          content: {},
          columns: [
            {
              id: 'left',
              type: 'RICH_TEXT',
              content: {
                doc: {
                  type: 'doc',
                  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Left side' }] }],
                },
              },
            },
            null,
          ],
        },
      ]}
      assets={{}}
      useAssetUrl={() => readyAccess}
    />,
  );
  expect(screen.getByText('Common questions')).toBeInTheDocument();
  const accordion = screen.getByText('Common questions').closest('summary');
  expect(accordion?.lastElementChild?.tagName.toLowerCase()).toBe('svg');
  expect(await screen.findByText('Answers')).toBeInTheDocument();
  expect(await screen.findByText('Left side')).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Column 2' })).toHaveClass('min-w-0');
  expect(screen.getByRole('region', { name: 'Column 2' })).not.toHaveClass('bg-white', 'shadow-sm');
  expect(screen.getByRole('region', { name: 'Lesson preview' })).toHaveClass(
    'min-w-0',
    'max-w-full',
  );
});

it('renders unknown blocks with a neutral placeholder', () => {
  render(
    <LessonContentView
      blocks={[{ id: 'unknown', type: 'CUSTOM', content: {} }]}
      assets={{}}
      useAssetUrl={() => readyAccess}
    />,
  );
  expect(screen.getByText('This content block can’t be previewed.')).toBeInTheDocument();
});

it('renders images with optional caption and decorative empty alt text', () => {
  const { container } = render(
    <LessonContentView
      blocks={[
        {
          id: 'image',
          type: 'IMAGE',
          assetId: readyAsset.id,
          content: { alt: '', caption: 'Sensor overview' },
        },
      ]}
      assets={{ [readyAsset.id]: readyAsset }}
      useAssetUrl={() => readyAccess}
    />,
  );
  const image = container.querySelector('img');
  expect(image).not.toBeNull();
  expect(image).toHaveAttribute('alt', '');
  expect(image).toHaveAttribute('loading', 'lazy');
  expect(screen.getByText('Sensor overview')).toBeInTheDocument();
});

it('loads the protected lesson player and starts playback on request', async () => {
  const user = userEvent.setup();
  const originalUserAgent = Object.getOwnPropertyDescriptor(navigator, 'userAgent');
  Object.defineProperty(navigator, 'userAgent', {
    configurable: true,
    value:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15',
  });
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  const load = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
  const canPlayType = vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('maybe');
  vi.mocked(fetchStudentLessonAssetAccess).mockResolvedValueOnce({
    url: 'https://example.test/lesson/video/hls/index.m3u8',
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    type: 'VIDEO',
    mimeType: 'application/vnd.apple.mpegurl',
    viewer: {
      name: 'Taylor Student',
      steamxId: 'STU-001',
      schoolName: 'North High',
      issuedAt: new Date().toISOString(),
    },
  });
  const useAssetUrl = vi.fn(() => readyAccess);
  const { container, unmount } = render(
    <LessonContentView
      blocks={[
        {
          id: 'video',
          type: 'VIDEO',
          assetId: readyAsset.id,
          content: { caption: 'Wiring demo' },
        },
      ]}
      assets={{ [readyAsset.id]: readyAsset }}
      useAssetUrl={useAssetUrl}
      lessonReference={{ deliveryId: 'delivery-1', lessonId: 'lesson-1' }}
    />,
  );
  const video = await screen.findByLabelText(readyAsset.title);
  expect(fetchStudentLessonAssetAccess).toHaveBeenCalledWith(
    'delivery-1',
    'lesson-1',
    readyAsset.id,
    expect.any(AbortSignal),
  );
  expect(useAssetUrl).toHaveBeenCalledWith('');
  expect(video).toHaveAttribute('preload', 'metadata');
  expect(video).toHaveProperty('muted', true);
  expect(video).toHaveProperty('controls', false);
  expect(video).toHaveAttribute('controlslist', 'nodownload noremoteplayback');
  expect(video).toHaveAttribute('disablepictureinpicture');
  expect(video).toHaveAttribute('disableremoteplayback');
  expect(video).toHaveAttribute('crossorigin', 'use-credentials');
  await user.click(screen.getByRole('button', { name: 'Play video' }));
  expect(play).toHaveBeenCalledOnce();
  fireEvent.play(video);
  expect(screen.getByRole('button', { name: 'Pause video' })).toBeInTheDocument();
  expect(screen.getByRole('slider', { name: 'Seek video' })).toBeInTheDocument();
  expect(screen.getByText(/^Taylor Student · STU-001 · North High ·/)).toBeInTheDocument();
  expect(screen.getByText('Wiring demo')).toBeInTheDocument();
  Object.defineProperty(video, 'paused', { configurable: true, value: false });
  await user.click(screen.getByRole('button', { name: 'Pause video' }));
  fireEvent.pause(video);
  expect(pause).toHaveBeenCalledOnce();
  expect(screen.getByRole('button', { name: 'Play video' })).toBeInTheDocument();
  expect(video).toHaveAttribute('src', 'https://example.test/lesson/video/hls/index.m3u8');
  expect(video).not.toHaveAttribute('controls');
  expect(video).toHaveAttribute('playsinline');
  await user.click(screen.getByRole('button', { name: 'Expand media' }));
  expect(container.querySelector('.watermark-container')).toHaveClass('watermark-expanded');
  expect(screen.getByRole('button', { name: 'Exit expanded view' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Unmute video' }));
  expect(video).toHaveProperty('muted', false);
  unmount();
  expect(video).not.toHaveAttribute('src');
  play.mockRestore();
  pause.mockRestore();
  load.mockRestore();
  canPlayType.mockRestore();
  if (originalUserAgent) {
    Object.defineProperty(navigator, 'userAgent', originalUserAgent);
  } else {
    Reflect.deleteProperty(navigator, 'userAgent');
  }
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
  expect(await screen.findByText(/Your access to this course has ended/)).toBeInTheDocument();
});

it('shows no longer available when the protected video is not found', async () => {
  vi.mocked(fetchStudentLessonAssetAccess).mockRejectedValueOnce(
    new ApiError(404, 'Video unavailable', { code: 'NOT_FOUND' }),
  );
  render(
    <LessonContentView
      blocks={[{ id: 'video', type: 'VIDEO', assetId: readyAsset.id, content: {} }]}
      assets={{ [readyAsset.id]: readyAsset }}
      useAssetUrl={() => readyAccess}
      lessonReference={{ deliveryId: 'delivery-1', lessonId: 'lesson-1' }}
    />,
  );
  expect(await screen.findByText('This video is no longer available.')).toBeInTheDocument();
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

it('renders a watermarked PDF viewer with title and caption', () => {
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
      useAssetUrl={() => readyAccess}
    />,
  );
  expect(screen.queryByRole('link', { name: 'Open PDF' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Expand media' })).toBeInTheDocument();
  expect(container.querySelector('.watermark-pdf')).toBeInTheDocument();
  expect(container.querySelector('figure > div > span svg')).toBeInTheDocument();
  expect(screen.getByTitle(readyAsset.title)).toHaveAttribute('src', readyAccess.data.url);
  expect(screen.getByText(readyAsset.title)).toBeInTheDocument();
  expect(screen.getByText(/^Taylor Student · STU-001 · North High ·/)).toBeInTheDocument();
  expect(screen.getByText('Read this handout')).toBeInTheDocument();
});

it('shows loading and retries asset access errors', async () => {
  const user = userEvent.setup();
  const access = {
    ...readyAccess,
    data: undefined as { url: string } | undefined,
    isPending: true,
    error: null as unknown,
  };
  const { rerender } = render(
    <LessonContentView
      blocks={[{ id: 'image', type: 'IMAGE', assetId: readyAsset.id, content: {} }]}
      assets={{ [readyAsset.id]: readyAsset }}
      useAssetUrl={() => access}
    />,
  );
  const loadingPreview = screen.getByRole('status', { name: 'Loading lesson file' });
  expect(loadingPreview).toBeInTheDocument();
  expect(loadingPreview).toHaveClass('bg-brand-side');
  expect(loadingPreview).not.toHaveClass('bg-linear-to-br');
  expect(loadingPreview.querySelector('svg')).toBeInTheDocument();
  access.isPending = false;
  access.isError = true;
  access.error = new Error('Access denied');
  rerender(
    <LessonContentView
      blocks={[{ id: 'image', type: 'IMAGE', assetId: readyAsset.id, content: {} }]}
      assets={{ [readyAsset.id]: readyAsset }}
      useAssetUrl={() => access}
    />,
  );
  expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong.');
  await user.click(screen.getByRole('button', { name: 'Retry preview' }));
  expect(readyAccess.refetch).toHaveBeenCalledOnce();
});

it('explains empty, archived, and not-ready asset states', () => {
  render(
    <LessonContentView
      blocks={[
        { id: 'empty', type: 'IMAGE', content: {} },
        { id: 'archived', type: 'PDF', assetId: 'old', content: {} },
        { id: 'processing', type: 'VIDEO', assetId: 'processing', content: {} },
      ]}
      assets={{
        old: { ...readyAsset, id: 'old', status: 'ARCHIVED' },
        processing: { ...readyAsset, id: 'processing', file: { status: 'PROCESSING' } },
      }}
      useAssetUrl={() => readyAccess}
    />,
  );
  expect(screen.getByText('No file chosen.')).toBeInTheDocument();
  expect(screen.getByText('This file has been archived.')).toBeInTheDocument();
  expect(screen.getByText('This file is not ready to preview.')).toBeInTheDocument();
});
