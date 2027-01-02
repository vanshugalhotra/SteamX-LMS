import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fetchAssetAccess } from '../api';
import { fetchSession } from '@/features/auth/api/api';
import { ApiError } from '@/lib/api-client';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { ProtectedPdfViewer } from './ProtectedPdfViewer';

const pdfMocks = vi.hoisted(() => {
  const renderTask = { promise: Promise.resolve(), cancel: vi.fn() };
  const page = {
    getViewport: vi.fn(({ scale }: { scale: number }) => ({
      width: 612 * scale,
      height: 792 * scale,
    })),
    render: vi.fn(() => renderTask),
  };
  const document = {
    numPages: 50,
    getPage: vi.fn(() => Promise.resolve(page)),
  };
  const loadingTask = {
    promise: Promise.resolve(document),
    destroy: vi.fn(),
  };
  return {
    document,
    getDocument: vi.fn(() => loadingTask),
    loadingTask,
    page,
    renderTask,
  };
});

vi.mock('pdfjs-dist/legacy/build/pdf.mjs', () => ({
  GlobalWorkerOptions: {},
  getDocument: pdfMocks.getDocument,
}));
vi.mock('../api', () => ({
  fetchAssetAccess: vi.fn(),
}));
vi.mock('@/features/auth/api/api', () => ({
  fetchSession: vi.fn(),
}));

const profile = {
  id: 'user-1',
  steamxId: 'STU-001',
  name: 'Taylor Student',
  roleKey: 'STUDENT',
  userType: 'STUDENT',
  schoolId: 'school-1',
  mustChangePassword: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(fetchAssetAccess).mockResolvedValue({
    url: 'https://media.example.test/signed/document.pdf',
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    type: 'PDF',
    mimeType: 'application/pdf',
  });
  vi.mocked(fetchSession).mockResolvedValue(profile);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    {} as CanvasRenderingContext2D,
  );
});

afterEach(() => {
  // Unmount first: a still-mounted viewer would draw on the real, unsupported jsdom canvas.
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('loads a credentialed PDF on demand and renders viewer identity and controls', async () => {
  // Two pages are near the visible part; the other 48 must not be drawn.
  let observed = 0;
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      disconnect = vi.fn();
      private readonly report: (entries: { isIntersecting: boolean }[]) => void;
      constructor(report: (entries: { isIntersecting: boolean }[]) => void) {
        this.report = report;
      }
      observe() {
        observed += 1;
        this.report([{ isIntersecting: observed <= 2 }]);
      }
    },
  );
  const { container, unmount } = render(
    <ProtectedPdfViewer reference={{ kind: 'asset', assetId: 'asset-1' }} title="Course handout" />,
  );

  expect(await screen.findByText('Page 1 of 50')).toBeInTheDocument();
  expect(await screen.findAllByText('Taylor Student')).toHaveLength(2);
  expect(screen.getAllByText(/^STU-001 · /)).toHaveLength(2);
  expect(fetchAssetAccess).toHaveBeenCalledWith('asset-1', expect.any(AbortSignal));
  expect(fetchSession).toHaveBeenCalledWith(expect.any(AbortSignal));
  expect(getDocument).toHaveBeenCalledWith({
    url: 'https://media.example.test/signed/document.pdf',
    withCredentials: true,
    disableAutoFetch: true,
  });
  expect(pdfMocks.document.getPage.mock.calls.length).toBeLessThan(10);
  expect(container.querySelector('iframe, embed, object, a[href]')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /download|print/i })).not.toBeInTheDocument();

  unmount();
  expect(pdfMocks.loadingTask.destroy).toHaveBeenCalledOnce();
});

it('shows access-ended and unavailable states for revoked or missing PDFs', async () => {
  vi.mocked(fetchAssetAccess).mockRejectedValueOnce(
    new ApiError(403, 'Access ended', { code: 'SUBSCRIPTION_EXPIRED' }),
  );
  const { rerender } = render(
    <ProtectedPdfViewer reference={{ kind: 'asset', assetId: 'asset-1' }} title="Course handout" />,
  );
  expect(await screen.findByText(/Access to this course has ended/)).toBeInTheDocument();

  vi.mocked(fetchAssetAccess).mockRejectedValueOnce(
    new ApiError(404, 'PDF unavailable', { code: 'NOT_FOUND' }),
  );
  rerender(
    <ProtectedPdfViewer reference={{ kind: 'asset', assetId: 'asset-2' }} title="Course handout" />,
  );
  await waitFor(() => {
    expect(screen.getByText('This PDF is no longer available.')).toBeInTheDocument();
  });
});

it('blocks right-click on a PDF page, but not on the PDF controls', async () => {
  render(
    <ProtectedPdfViewer reference={{ kind: 'asset', assetId: 'asset-1' }} title="Course handout" />,
  );

  // fireEvent returns false when the default action was prevented.
  expect(fireEvent.contextMenu(await screen.findByLabelText('Page 1'))).toBe(false);
  expect(fireEvent.contextMenu(screen.getByText('Page 1 of 50'))).toBe(true);
});

it('renews access before the PDF link expires and keeps the viewer open', async () => {
  const renewedDocument = { ...pdfMocks.document };
  const renewedTask = { promise: Promise.resolve(renewedDocument), destroy: vi.fn() };
  pdfMocks.getDocument.mockReturnValueOnce(pdfMocks.loadingTask).mockReturnValueOnce(renewedTask);
  vi.mocked(fetchAssetAccess)
    .mockResolvedValueOnce({
      url: 'https://media.example.test/signed/first.pdf',
      expiresAt: new Date(Date.now() + 1200).toISOString(),
      type: 'PDF',
      mimeType: 'application/pdf',
    })
    .mockResolvedValueOnce({
      url: 'https://media.example.test/signed/second.pdf',
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      type: 'PDF',
      mimeType: 'application/pdf',
    });
  const { unmount } = render(
    <ProtectedPdfViewer reference={{ kind: 'asset', assetId: 'asset-1' }} title="Course handout" />,
  );
  expect(await screen.findByText('Page 1 of 50')).toBeInTheDocument();

  await waitFor(
    () => {
      expect(pdfMocks.getDocument).toHaveBeenCalledTimes(2);
    },
    { timeout: 3000 },
  );
  expect(pdfMocks.getDocument).toHaveBeenLastCalledWith({
    url: 'https://media.example.test/signed/second.pdf',
    withCredentials: true,
    disableAutoFetch: true,
  });
  // The reader keeps the open viewer: no expired message, and only the old document is released.
  expect(screen.getByText('Page 1 of 50')).toBeInTheDocument();
  expect(screen.queryByText(/has expired/)).not.toBeInTheDocument();
  await waitFor(() => {
    expect(pdfMocks.loadingTask.destroy).toHaveBeenCalledOnce();
  });
  expect(renewedTask.destroy).not.toHaveBeenCalled();

  unmount();
  expect(renewedTask.destroy).toHaveBeenCalledOnce();
});
