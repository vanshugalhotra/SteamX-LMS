import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { PATHS } from '@/lib/paths';
import { TestRouter } from '@/test/TestRouter';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { createAsset, requestAssetFileUpload, completeAssetFileUpload, deleteAsset, putAssetFile } =
  vi.hoisted(() => ({
    createAsset: vi.fn(),
    requestAssetFileUpload: vi.fn(),
    completeAssetFileUpload: vi.fn(),
    deleteAsset: vi.fn(),
    putAssetFile: vi.fn(),
  }));

vi.mock('../api/api', () => ({
  createAsset,
  requestAssetFileUpload,
  completeAssetFileUpload,
  deleteAsset,
  fetchAssets: vi.fn(() => Promise.resolve({ items: [], page: 1, limit: 20, total: 0 })),
}));

vi.mock('../api/put-asset-file', () => ({
  AssetPutError: class AssetPutError extends Error {},
  putAssetFile,
}));

import { useAssetUpload } from './use-asset-upload';
import { AssetUploadForm } from '../components/AssetUploadForm';
import { ReplaceAssetFile } from '../components/ReplaceAssetFile';
import type { AssetDetail } from '../model/types';

type ReplaceAsset = Pick<AssetDetail, 'id' | 'type' | 'title' | 'file' | 'replacement' | 'usedIn'>;

function ReplaceHarness({
  asset,
  blockedReason = null,
}: {
  asset: ReplaceAsset;
  blockedReason?: string | null;
}) {
  const upload = useAssetUpload({ existingAsset: asset });
  return <ReplaceAssetFile asset={asset} upload={upload} blockedReason={blockedReason} />;
}

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <TestRouter>{children}</TestRouter>
      </QueryClientProvider>
    );
  };
}

const replacementRequest = {
  asset: {
    id: 'asset-1',
    type: 'IMAGE',
    title: 'Diagram',
    status: 'ACTIVE',
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    file: null,
  },
  file: {
    id: 'file-2',
    assetId: 'asset-1',
    status: 'UPLOADING',
    originalFilename: 'new.png',
    mimeType: 'image/png',
    sizeBytes: 16,
    lastError: null,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
  upload: {
    url: 'https://storage.example/upload',
    method: 'PUT',
    headers: { 'Content-Type': 'image/png', 'If-None-Match': '*' },
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  },
};

describe('useAssetUpload replacement mode', () => {
  beforeEach(() => {
    createAsset.mockReset();
    requestAssetFileUpload.mockReset();
    completeAssetFileUpload.mockReset();
    putAssetFile.mockReset();
    requestAssetFileUpload.mockResolvedValue(replacementRequest);
    completeAssetFileUpload.mockResolvedValue({ ...replacementRequest.file, status: 'READY' });
    putAssetFile.mockImplementation(
      (_upload: unknown, _file: File, onProgress: (value: number) => void) => ({
        promise: Promise.resolve().then(() => {
          onProgress(100);
        }),
        abort: vi.fn(),
      }),
    );
  });

  describe('useAssetUpload video processing', () => {
    const videoRequest = {
      ...replacementRequest,
      asset: { ...replacementRequest.asset, type: 'VIDEO' },
      file: { ...replacementRequest.file, originalFilename: 'video.mp4', mimeType: 'video/mp4' },
    };
    const processingFile = { ...videoRequest.file, status: 'PROCESSING' };

    beforeEach(() => {
      createAsset.mockReset();
      requestAssetFileUpload.mockReset();
      completeAssetFileUpload.mockReset();
      putAssetFile.mockReset();
      createAsset.mockResolvedValue(videoRequest);
      requestAssetFileUpload.mockResolvedValue(videoRequest);
      completeAssetFileUpload.mockResolvedValue(processingFile);
      putAssetFile.mockReturnValue({ promise: Promise.resolve(), abort: vi.fn() });
    });

    function videoFile() {
      const bytes = new Uint8Array([
        0, 0, 0, 16, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 0, 0,
      ]);
      return new File([bytes], 'video.mp4', { type: 'video/mp4' });
    }

    it('opens the asset page once a new video is processing', async () => {
      const router = createMemoryRouter(
        [
          { path: '/upload', element: <AssetUploadForm /> },
          { path: PATHS.admin.assetView('asset-1'), element: <p>Asset page</p> },
        ],
        { initialEntries: ['/upload'] },
      );
      render(
        <QueryClientProvider client={new QueryClient()}>
          <RouterProvider router={router} />
        </QueryClientProvider>,
      );
      const input = document.querySelector('input[type=file]');
      if (!input) throw new Error('No file input');
      fireEvent.change(input, { target: { files: [videoFile()] } });
      await waitFor(() => {
        expect(screen.getByLabelText(/Asset title/)).toHaveValue('video');
      });
      fireEvent.click(screen.getByRole('button', { name: 'Upload asset' }));
      expect(await screen.findByText('Asset page')).toBeInTheDocument();
      expect(completeAssetFileUpload).toHaveBeenCalledOnce();
    });

    it('leaves a processing replacement to the asset page', async () => {
      const { result } = renderHook(
        () => useAssetUpload({ existingAsset: { id: 'asset-1', type: 'VIDEO' } }),
        { wrapper: createWrapper() },
      );
      await act(async () => {
        await result.current.chooseFile(videoFile());
      });
      await act(async () => {
        await result.current.startUpload();
      });
      expect(result.current.phase).toBe('idle');
      expect(result.current.file).toBeNull();
      expect(result.current.error).toBeNull();
      expect(completeAssetFileUpload).toHaveBeenCalledOnce();
    });
  });

  it('requests a replacement, uploads it, and completes without creating an asset', async () => {
    const { result } = renderHook(
      () => useAssetUpload({ existingAsset: { id: 'asset-1', type: 'IMAGE' } }),
      { wrapper: createWrapper() },
    );
    const signature = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0,
    ]);
    const file = new File([signature], 'new.png', { type: 'image/png' });

    await act(async () => {
      await result.current.chooseFile(file);
    });
    await act(async () => {
      await result.current.startUpload();
    });

    await waitFor(() => {
      expect(result.current.phase).toBe('ready');
    });
    expect(requestAssetFileUpload).toHaveBeenCalledWith('asset-1', {
      filename: 'new.png',
      mimeType: 'image/png',
      sizeBytes: 16,
    });
    expect(putAssetFile).toHaveBeenCalledWith(
      replacementRequest.upload,
      file,
      expect.any(Function),
    );
    expect(completeAssetFileUpload).toHaveBeenCalledWith('asset-1', 'file-2');
    expect(createAsset).not.toHaveBeenCalled();
  });

  it('rejects a replacement whose type differs from the asset', async () => {
    const { result } = renderHook(
      () => useAssetUpload({ existingAsset: { id: 'asset-1', type: 'IMAGE' } }),
      { wrapper: createWrapper() },
    );
    const file = new File(['%PDF-1.7 12345678'], 'new.pdf', { type: 'application/pdf' });

    await act(async () => {
      await result.current.chooseFile(file);
    });

    expect(result.current.fileError).toBe(
      'The file must be the same type as the asset. Choose another file or cancel.',
    );
    expect(result.current.validatedFile).toBeNull();
    expect(requestAssetFileUpload).not.toHaveBeenCalled();
  });

  const PNG = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0,
  ]);
  const pngFile = (name = 'robot-arm.png') => new File([PNG], name, { type: 'image/png' });

  describe('cancelling', () => {
    beforeEach(() => {
      deleteAsset.mockReset();
      deleteAsset.mockResolvedValue(undefined);
      createAsset.mockResolvedValue(replacementRequest);
      // Like the real task: pending until it is aborted.
      putAssetFile.mockImplementation(() => {
        let abort: () => void = vi.fn();
        const promise = new Promise<void>((_resolve, reject) => {
          abort = () => {
            reject(new DOMException('Upload canceled.', 'AbortError'));
          };
        });
        return {
          promise,
          abort: () => {
            abort();
          },
        };
      });
    });

    async function startUpload(options?: Parameters<typeof useAssetUpload>[0]) {
      const hook = renderHook(() => useAssetUpload(options), { wrapper: createWrapper() });
      await act(async () => {
        await hook.result.current.chooseFile(pngFile());
      });
      act(() => {
        void hook.result.current.startUpload();
      });
      await waitFor(() => {
        expect(putAssetFile).toHaveBeenCalledOnce();
      });
      return hook;
    }

    it('deletes a cancelled new asset and keeps the file and title', async () => {
      const { result } = await startUpload();
      act(() => {
        result.current.cancelUpload();
      });
      await waitFor(() => {
        expect(result.current.phase).toBe('idle');
      });
      await waitFor(() => {
        expect(deleteAsset.mock.calls[0]?.[0]).toBe('asset-1');
      });
      expect(result.current.title).toBe('robot arm');
      expect(result.current.validatedFile).not.toBeNull();
      expect(result.current.error).toBeNull();
    });

    it('never deletes the asset when a replacement is cancelled', async () => {
      const { result } = await startUpload({ existingAsset: { id: 'asset-1', type: 'IMAGE' } });
      act(() => {
        result.current.cancelUpload();
      });
      await waitFor(() => {
        expect(result.current.phase).toBe('idle');
      });
      expect(deleteAsset).not.toHaveBeenCalled();
    });

    it('deletes the new asset when the admin leaves during the upload', async () => {
      const { unmount } = await startUpload();
      unmount();
      await waitFor(() => {
        expect(deleteAsset).toHaveBeenCalledOnce();
      });
    });

    it('sends nothing when the admin leaves while the upload is being prepared', async () => {
      let resolveCreate: (value: typeof replacementRequest) => void = vi.fn();
      createAsset.mockReturnValue(
        new Promise((resolve) => {
          resolveCreate = resolve;
        }),
      );
      const { result, unmount } = renderHook(() => useAssetUpload(), { wrapper: createWrapper() });
      await act(async () => {
        await result.current.chooseFile(pngFile());
      });
      act(() => {
        void result.current.startUpload();
      });
      await waitFor(() => {
        expect(createAsset).toHaveBeenCalledOnce();
      });
      unmount();
      resolveCreate(replacementRequest);
      await waitFor(() => {
        expect(deleteAsset).toHaveBeenCalledOnce();
      });
      expect(putAssetFile).not.toHaveBeenCalled();
    });
  });

  it('asks before replacing a live file', async () => {
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: () => 'blob:new', revokeObjectURL: vi.fn() }),
    );
    const asset: ReplaceAsset = {
      id: 'asset-1',
      type: 'IMAGE',
      title: 'Robot arm',
      file: { ...replacementRequest.file, status: 'READY' },
      replacement: null,
      usedIn: { total: 3, items: [] },
    };
    render(<ReplaceHarness asset={asset} />, { wrapper: createWrapper() });
    fireEvent.change(screen.getByLabelText('Choose replacement file'), {
      target: { files: [pngFile()] },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Replace file' }));

    const dialog = screen.getByRole('dialog', { name: 'Replace the file of “Robot arm”?' });
    expect(dialog).toHaveTextContent('Used in 3 lessons.');
    expect(requestAssetFileUpload).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Replace file' }));
    expect(await screen.findByText('The new file is live.')).toBeInTheDocument();
    expect(requestAssetFileUpload).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });
});
