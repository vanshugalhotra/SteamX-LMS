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
import { TestRouter } from '@/test/TestRouter';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const {
  createAsset,
  requestAssetFileUpload,
  completeAssetFileUpload,
  fetchAssetFile,
  deleteAsset,
  putAssetFile,
} = vi.hoisted(() => ({
  createAsset: vi.fn(),
  requestAssetFileUpload: vi.fn(),
  completeAssetFileUpload: vi.fn(),
  fetchAssetFile: vi.fn(),
  deleteAsset: vi.fn(),
  putAssetFile: vi.fn(),
}));

vi.mock('../api/api', () => ({
  createAsset,
  requestAssetFileUpload,
  completeAssetFileUpload,
  fetchAssetFile,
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
  return (
    <ReplaceAssetFile
      asset={asset}
      upload={upload}
      blockedReason={blockedReason}
      disabled={false}
    />
  );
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
    fetchAssetFile.mockReset();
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
      fetchAssetFile.mockReset();
      putAssetFile.mockReset();
      createAsset.mockResolvedValue(videoRequest);
      requestAssetFileUpload.mockResolvedValue(videoRequest);
      completeAssetFileUpload.mockResolvedValue(processingFile);
      putAssetFile.mockReturnValue({ promise: Promise.resolve(), abort: vi.fn() });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    function videoFile() {
      const bytes = new Uint8Array([
        0, 0, 0, 16, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 0, 0,
      ]);
      return new File([bytes], 'video.mp4', { type: 'video/mp4' });
    }

    async function selectVideo(chooseFile: (file: File) => Promise<void>) {
      await act(async () => {
        await chooseFile(videoFile());
      });
    }

    it('shows processing instead of a finalization error in the upload form', async () => {
      render(<AssetUploadForm />, { wrapper: createWrapper() });
      fireEvent.change(screen.getByLabelText('Choose an asset file'), {
        target: { files: [videoFile()] },
      });
      await screen.findByText('video.mp4', { selector: 'p' });
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Upload asset' })).toBeEnabled(),
      );
      fireEvent.click(screen.getByRole('button', { name: 'Upload asset' }));
      expect(await screen.findByText('Processing your video…')).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /retry/i })).not.toBeInTheDocument();
    });

    it('keeps replacement processing visible when the asset becomes blocked', async () => {
      const asset: ReplaceAsset = {
        id: 'asset-1',
        type: 'VIDEO',
        title: 'Robot arm',
        file: null,
        replacement: null,
        usedIn: { total: 0, items: [] },
      };
      const { rerender } = render(<ReplaceHarness asset={asset} />, { wrapper: createWrapper() });
      fireEvent.change(screen.getByLabelText('Choose replacement file'), {
        target: { files: [videoFile()] },
      });
      fireEvent.click(await screen.findByRole('button', { name: 'Upload file' }));
      expect(await screen.findByText(/Processing the new video…/)).toBeInTheDocument();
      rerender(<ReplaceHarness asset={asset} blockedReason="A file is still being processed." />);
      expect(screen.getByText(/Processing the new video…/)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /retry/i })).not.toBeInTheDocument();
    });

    it('polls until ready without retrying completion', async () => {
      fetchAssetFile
        .mockResolvedValueOnce(processingFile)
        .mockResolvedValueOnce({ ...processingFile, status: 'READY' });
      const { result, unmount } = renderHook(() => useAssetUpload(), { wrapper: createWrapper() });
      await selectVideo(result.current.chooseFile);
      vi.useFakeTimers();
      await act(async () => {
        await result.current.startUpload();
      });

      expect(result.current.phase).toBe('processing');
      expect(result.current.busy).toBe(true);
      expect(result.current.error).toBeNull();
      expect(result.current.canRetry).toBe(false);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_000);
      });
      expect(result.current.phase).toBe('processing');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_000);
      });
      expect(result.current.phase).toBe('ready');
      expect(fetchAssetFile).toHaveBeenCalledTimes(2);
      expect(fetchAssetFile).toHaveBeenCalledWith('asset-1', 'file-2');
      expect(completeAssetFileUpload).toHaveBeenCalledTimes(1);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(30_000);
      });
      expect(fetchAssetFile).toHaveBeenCalledTimes(2);
      unmount();
    });

    it('shows the processing failure and stops polling for replacement uploads', async () => {
      fetchAssetFile.mockResolvedValue({
        ...processingFile,
        status: 'FAILED',
        lastError: 'PROCESSING_FAILED',
      });
      const { result } = renderHook(
        () => useAssetUpload({ existingAsset: { id: 'asset-1', type: 'VIDEO' } }),
        { wrapper: createWrapper() },
      );
      await selectVideo(result.current.chooseFile);
      vi.useFakeTimers();
      await act(async () => {
        await result.current.startUpload();
        await vi.advanceTimersByTimeAsync(10_000);
      });
      expect(result.current.phase).toBe('failed');
      expect(result.current.error).toBe('The file uploaded, but could not be processed.');
      expect(result.current.retryStep).toBe('replace');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(30_000);
      });
      expect(fetchAssetFile).toHaveBeenCalledTimes(1);
      expect(completeAssetFileUpload).toHaveBeenCalledTimes(1);
    });

    it('retries a failed status check without completing the upload again', async () => {
      fetchAssetFile
        .mockRejectedValueOnce(new Error('Network unavailable'))
        .mockResolvedValueOnce({ ...processingFile, status: 'READY' });
      const { result } = renderHook(() => useAssetUpload(), { wrapper: createWrapper() });
      await selectVideo(result.current.chooseFile);
      vi.useFakeTimers();
      await act(async () => {
        await result.current.startUpload();
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_000);
      });
      expect(result.current.phase).toBe('failed');
      expect(result.current.error).toMatchObject({
        context: 'Could not check file processing status.',
      });
      expect(result.current.retryStep).toBe('status');
      await act(async () => {
        await result.current.retryUpload();
      });
      expect(result.current.phase).toBe('processing');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_000);
      });
      expect(result.current.phase).toBe('ready');
      expect(completeAssetFileUpload).toHaveBeenCalledTimes(1);
    });

    it('polls if retrying completion returns processing', async () => {
      completeAssetFileUpload.mockRejectedValueOnce(new Error('Network unavailable'));
      fetchAssetFile.mockResolvedValue({ ...processingFile, status: 'READY' });
      const { result } = renderHook(() => useAssetUpload(), { wrapper: createWrapper() });
      await selectVideo(result.current.chooseFile);
      vi.useFakeTimers();
      await act(async () => {
        await result.current.startUpload();
      });
      expect(result.current.retryStep).toBe('complete');
      await act(async () => {
        await result.current.retryUpload();
      });
      expect(result.current.phase).toBe('processing');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_000);
      });
      expect(result.current.phase).toBe('ready');
      expect(completeAssetFileUpload).toHaveBeenCalledTimes(2);
      expect(fetchAssetFile).toHaveBeenCalledTimes(1);
    });

    it('stops polling when unmounted', async () => {
      fetchAssetFile.mockResolvedValue(processingFile);
      const { result, unmount } = renderHook(() => useAssetUpload(), { wrapper: createWrapper() });
      await selectVideo(result.current.chooseFile);
      vi.useFakeTimers();
      await act(async () => {
        await result.current.startUpload();
      });
      unmount();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(30_000);
      });
      expect(fetchAssetFile).not.toHaveBeenCalled();
    });

    it('ignores a status response after the upload is reset', async () => {
      let resolveStatus: (value: typeof processingFile) => void = () => {
        throw new Error('Status request was not started');
      };
      fetchAssetFile.mockReturnValue(
        new Promise<typeof processingFile>((resolve) => {
          resolveStatus = resolve;
        }),
      );
      const { result } = renderHook(() => useAssetUpload(), { wrapper: createWrapper() });
      await selectVideo(result.current.chooseFile);
      vi.useFakeTimers();
      await act(async () => {
        await result.current.startUpload();
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_000);
      });
      expect(fetchAssetFile).toHaveBeenCalledTimes(1);
      act(() => {
        result.current.reset();
      });
      await act(async () => {
        resolveStatus({ ...processingFile, status: 'READY' });
        await Promise.resolve();
      });
      expect(result.current.phase).toBe('idle');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(30_000);
      });
      expect(fetchAssetFile).toHaveBeenCalledTimes(1);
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

  it('follows the filename with the title until the admin types one', async () => {
    const { result } = renderHook(() => useAssetUpload(), { wrapper: createWrapper() });
    const choose = (name: string) =>
      act(async () => {
        await result.current.chooseFile(pngFile(name));
      });

    await choose('robot-arm.png');
    expect(result.current.title).toBe('robot arm');
    await choose(`${'a'.repeat(240)}.png`);
    expect(result.current.title).toHaveLength(200);
    act(() => {
      result.current.setTitle('My title');
    });
    await choose('other.png');
    expect(result.current.title).toBe('My title');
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
