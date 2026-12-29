import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fetchAssetAccess } from '@/features/admin/assets/api/api';
import { fetchSchool } from '@/features/admin/schools/api/api';
import { fetchSession } from '@/features/auth/api/api';
import { ApiError } from '@/lib/api-client';
import { getDocument } from 'pdfjs-dist';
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

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: {},
  getDocument: pdfMocks.getDocument,
}));
vi.mock('@/features/admin/assets/api/api', () => ({
  fetchAssetAccess: vi.fn(),
}));
vi.mock('@/features/admin/schools/api/api', () => ({
  fetchSchool: vi.fn(),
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
const school = {
  id: 'school-1',
  code: 'NORTH',
  name: 'North High',
  streetAddress: null,
  city: 'Northville',
  state: 'CA',
  postalCode: '00000',
  country: 'US',
  contactName: null,
  contactEmail: null,
  contactPhone: null,
  status: 'ACTIVE' as const,
  createdAt: '',
  updatedAt: '',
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
  vi.mocked(fetchSchool).mockResolvedValue(school);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    {} as CanvasRenderingContext2D,
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

it('loads a credentialed PDF on demand and renders viewer identity and controls', async () => {
  const { container, unmount } = render(
    <ProtectedPdfViewer reference={{ kind: 'asset', assetId: 'asset-1' }} title="Course handout" />,
  );

  expect(await screen.findByText('Page 1 of 50')).toBeInTheDocument();
  expect(await screen.findAllByText(/^Taylor Student · STU-001 · North High ·/)).toHaveLength(2);
  expect(fetchAssetAccess).toHaveBeenCalledWith('asset-1', expect.any(AbortSignal));
  expect(fetchSession).toHaveBeenCalledWith(expect.any(AbortSignal));
  expect(fetchSchool).toHaveBeenCalledWith('school-1', expect.any(AbortSignal));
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

it('does not announce every scrolled page and names the page area as a region', async () => {
  render(
    <ProtectedPdfViewer reference={{ kind: 'asset', assetId: 'asset-1' }} title="Course handout" />,
  );

  const indicator = await screen.findByText('Page 1 of 50');
  expect(indicator).not.toHaveAttribute('aria-live');
  expect(screen.getByRole('region', { name: 'PDF pages' })).toBeInTheDocument();
});

it('watermarks a PDF for an admin without a school, leaving the school name out', async () => {
  vi.mocked(fetchSession).mockResolvedValue({ ...profile, schoolId: null });
  render(
    <ProtectedPdfViewer reference={{ kind: 'asset', assetId: 'asset-1' }} title="Course handout" />,
  );

  const marks = await screen.findAllByText(/^Taylor Student · STU-001 · /);
  expect(marks[0]).not.toHaveTextContent(/undefined|· ·|North High/);
  expect(fetchSchool).not.toHaveBeenCalled();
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
