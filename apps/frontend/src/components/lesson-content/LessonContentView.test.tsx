import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

it('renders canonical color values as theme-mapped data attributes', async () => {
  const { container } = render(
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
                      text: 'Palette',
                      marks: [
                        { type: 'textStyle', attrs: { color: 'blue' } },
                        { type: 'highlight', attrs: { color: 'pink' } },
                      ],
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

  expect(await screen.findByText('Palette')).toBeInTheDocument();
  expect(container.querySelector('[data-text-color="blue"]')).toBeInTheDocument();
  expect(container.querySelector('mark[data-color="pink"]')).toBeInTheDocument();
  expect(container.querySelector('[data-text-color="blue"]')).not.toHaveAttribute('style');
  expect(container.querySelector('mark[data-color="pink"]')).not.toHaveAttribute('style');
});

it('renders callouts with a rounded semantic header and variant icon in student content', async () => {
  const { container } = render(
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
                  type: 'callout',
                  attrs: { variant: 'tip' },
                  content: [
                    {
                      type: 'paragraph',
                      content: [{ type: 'text', text: 'Helpful suggestion' }],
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

  const callout = container.querySelector('aside[data-callout="tip"]');
  expect(callout).toHaveClass('lesson-callout');
  expect(callout?.querySelector('.lesson-callout-heading')).toHaveTextContent('Tip');
  expect(callout?.querySelector('img.lesson-callout-icon')?.getAttribute('src')).toMatch(
    /^data:image\/svg\+xml,%3Csvg/,
  );
  expect(await screen.findByText('Helpful suggestion')).toBeInTheDocument();
});

it('reveals and hides hint accordion content', async () => {
  const user = userEvent.setup();
  const { container } = render(
    <LessonContentView
      blocks={[
        {
          id: 'hint',
          type: 'ACCORDION',
          content: {
            title: 'Try measuring again',
            variant: 'hint',
            body: { doc: { type: 'doc', content: [{ type: 'paragraph' }] } },
          },
        },
      ]}
      assets={{}}
      useAssetUrl={() => readyAccess}
    />,
  );
  const reveal = screen.getByRole('button', { name: 'Try measuring again' });
  expect(reveal).toHaveAttribute('aria-expanded', 'false');
  const hidden = container.querySelector('.lx-hbx');
  expect(hidden).not.toBeVisible();
  await user.click(reveal);
  expect(reveal).toHaveAttribute('aria-expanded', 'true');
  expect(reveal).toHaveTextContent('Hide');
  expect(hidden).toBeVisible();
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
    'max-w-205',
  );
});

it('shows a student contents list only for three or more saved headings', async () => {
  const { rerender } = render(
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
                  type: 'heading',
                  attrs: { level: 1 },
                  content: [{ type: 'text', text: 'Start' }],
                },
                {
                  type: 'heading',
                  attrs: { level: 2 },
                  content: [{ type: 'text', text: 'Explore' }],
                },
              ],
            },
          },
        },
        {
          id: 'accordion',
          type: 'ACCORDION',
          content: {
            title: 'Review',
            body: {
              doc: {
                type: 'doc',
                content: [
                  {
                    type: 'heading',
                    attrs: { level: 2 },
                    content: [{ type: 'text', text: 'Hidden answer' }],
                  },
                ],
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
              id: 'column-text',
              type: 'RICH_TEXT',
              content: {
                doc: {
                  type: 'doc',
                  content: [
                    {
                      type: 'heading',
                      attrs: { level: 2 },
                      content: [{ type: 'text', text: 'Finish' }],
                    },
                  ],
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
  const contents = screen.getByRole('navigation', { name: 'Lesson contents' });
  // Headings inside accordions stay hidden until opened, so they are not listed.
  expect(
    within(contents)
      .getAllByRole('link')
      .map((link) => link.textContent),
  ).toEqual(['Start', 'Explore', 'Finish']);
  const preview = screen.getByRole('region', { name: 'Lesson preview' });
  expect(preview).toHaveClass('grid-cols-[200px_minmax(0,760px)]');
  expect(preview.firstElementChild).toBe(screen.getByRole('complementary'));
  const contentsToggle = screen.getByRole('button', { name: 'Collapse lesson contents' });
  expect(contentsToggle).toHaveAttribute('aria-expanded', 'true');
  await waitFor(() => {
    expect(within(contents).getByRole('link', { name: 'Start' })).toHaveAttribute(
      'aria-current',
      'location',
    );
  });
  const linkedHeading = await screen.findByRole('heading', { name: 'Finish' });
  expect(linkedHeading.id).toBe(
    within(contents).getByRole('link', { name: 'Finish' }).getAttribute('href')?.slice(1),
  );
  const user = userEvent.setup();
  await user.click(contentsToggle);
  // Collapsed on a wide screen: the list hides and the lesson takes the full column.
  const expandToggle = screen.getByRole('button', { name: 'Expand lesson contents' });
  expect(expandToggle).toHaveAttribute('aria-expanded', 'false');
  const controlledNav = document.getElementById(expandToggle.getAttribute('aria-controls') ?? '');
  expect(controlledNav).not.toBeVisible();
  expect(screen.queryByRole('navigation', { name: 'Lesson contents' })).not.toBeInTheDocument();
  expect(preview).not.toHaveClass('grid-cols-[200px_minmax(0,760px)]');
  await user.click(screen.getByRole('button', { name: 'Expand lesson contents' }));
  expect(screen.getByRole('navigation', { name: 'Lesson contents' })).toBeVisible();
  expect(preview).toHaveClass('grid-cols-[200px_minmax(0,760px)]');
  expect(
    within(screen.getByRole('navigation', { name: 'Lesson contents' })).getAllByRole('link'),
  ).toHaveLength(3);

  rerender(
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
                  type: 'heading',
                  attrs: { level: 1 },
                  content: [{ type: 'text', text: 'Only one' }],
                },
                {
                  type: 'heading',
                  attrs: { level: 2 },
                  content: [{ type: 'text', text: 'And two' }],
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
  expect(screen.queryByRole('navigation', { name: 'Lesson contents' })).not.toBeInTheDocument();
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
  // The player sets the source in an effect, which can run after the video first appears.
  await waitFor(() => {
    expect(video).toHaveAttribute('crossorigin', 'use-credentials');
  });
  expect(video).toHaveAttribute('preload', 'metadata');
  expect(video).toHaveProperty('muted', true);
  expect(video).toHaveProperty('controls', false);
  expect(video).toHaveAttribute('controlslist', 'nodownload noremoteplayback');
  expect(video).toHaveAttribute('disablepictureinpicture');
  expect(video).toHaveAttribute('disableremoteplayback');
  await user.click(screen.getByRole('button', { name: 'Play video' }));
  expect(play).toHaveBeenCalledOnce();
  fireEvent.play(video);
  expect(screen.getByRole('button', { name: 'Pause video' })).toBeInTheDocument();
  expect(screen.getByRole('slider', { name: 'Seek video' })).toBeInTheDocument();
  expect(screen.getByText('Taylor Student')).toBeInTheDocument();
  expect(screen.getByText(/^STU-001 · /)).toBeInTheDocument();
  expect(screen.queryByText(/North High/)).not.toBeInTheDocument();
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
  expect(await screen.findByText(/Access to this course has ended/)).toBeInTheDocument();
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

it('shows a compact PDF card that loads the viewer only when opened', async () => {
  const user = userEvent.setup();
  render(
    <LessonContentView
      blocks={[{ id: 'pdf', type: 'PDF', assetId: readyAsset.id, content: { display: 'card' } }]}
      assets={{ [readyAsset.id]: readyAsset }}
      useAssetUrl={() => readyAccess}
    />,
  );
  expect(screen.getByText(readyAsset.title)).toBeInTheDocument();
  expect(screen.queryByTestId('protected-pdf-viewer')).not.toBeInTheDocument();
  const open = screen.getByRole('button', { name: 'Open' });
  expect(open).toHaveAttribute('aria-expanded', 'false');
  await user.click(open);
  expect(await screen.findByTestId('protected-pdf-viewer')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Close' }));
  expect(screen.queryByTestId('protected-pdf-viewer')).not.toBeInTheDocument();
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
  expect(loadingPreview).toHaveClass('bg-neutral-50');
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
  expect(await screen.findByRole('alert')).toHaveTextContent("This picture couldn't load.");
  await user.click(screen.getByRole('button', { name: 'Try again' }));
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

it('renders saved callouts, checklists and tables with disabled display-only checkboxes', async () => {
  const cell = (type: string, text: string) => ({
    type,
    attrs: { colspan: 1, rowspan: 1 },
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  });
  const { container } = render(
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
                  type: 'callout',
                  attrs: { variant: 'warning' },
                  content: [
                    { type: 'paragraph', content: [{ type: 'text', text: 'Unplug first' }] },
                  ],
                },
                {
                  type: 'taskList',
                  content: [
                    {
                      type: 'taskItem',
                      attrs: { checked: true },
                      content: [
                        { type: 'paragraph', content: [{ type: 'text', text: 'Wire it' }] },
                      ],
                    },
                    {
                      type: 'taskItem',
                      attrs: { checked: true },
                      content: [{ type: 'paragraph' }],
                    },
                  ],
                },
                {
                  type: 'table',
                  content: [{ type: 'tableRow', content: [cell('tableHeader', 'Pin')] }],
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

  expect(await screen.findByText('Unplug first')).toBeInTheDocument();
  expect(container.querySelector('[data-callout="warning"]')).toBeInTheDocument();
  expect(container.querySelector('th')).toHaveTextContent('Pin');
  const box = container.querySelector<HTMLInputElement>('input[type="checkbox"]');
  expect(box?.checked).toBe(true);
  expect(box).toBeDisabled();
  expect(container.querySelectorAll('ul[data-type="taskList"] > li')).toHaveLength(2);
  expect(container.querySelectorAll('ul[data-type="taskList"] > li[hidden]')).toHaveLength(1);
});

it('sizes videos to the chosen share of the column, full width by default', () => {
  vi.mocked(fetchStudentLessonAssetAccess).mockReturnValue(new Promise(() => undefined));
  const video = (id: string, size?: string) => ({
    id,
    type: 'VIDEO' as const,
    assetId: 'asset-1',
    content: size ? { size } : {},
  });
  const { container } = render(
    <LessonContentView
      blocks={[video('a'), video('b', 'small')]}
      assets={{ 'asset-1': readyAsset }}
      useAssetUrl={() => readyAccess}
      lessonReference={{ deliveryId: 'delivery-1', lessonId: 'lesson-1' }}
    />,
  );
  const wrappers = container.querySelectorAll<HTMLElement>('[data-media-size]');
  expect(wrappers[0].style.getPropertyValue('--sz')).toBe('100%');
  expect(wrappers[1].style.getPropertyValue('--sz')).toBe('35%');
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
