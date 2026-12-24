import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { TestRouter } from '@/test/TestRouter';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const {
  createAsset,
  requestAssetFileUpload,
  completeAssetFileUpload,
  fetchAssetFile,
  putAssetFile,
} = vi.hoisted(() => ({
  createAsset: vi.fn(),
  requestAssetFileUpload: vi.fn(),
  completeAssetFileUpload: vi.fn(),
  fetchAssetFile: vi.fn(),
  putAssetFile: vi.fn(),
}));

vi.mock('../api/api', () => ({
  createAsset,
  requestAssetFileUpload,
  completeAssetFileUpload,
  fetchAssetFile,
}));

vi.mock('../api/put-asset-file', () => ({
  AssetPutError: class AssetPutError extends Error {},
  putAssetFile,
}));

import { useAssetUpload } from './use-asset-upload';
import { AssetUploadForm } from '../components/AssetUploadForm';
import { ReplaceAssetFile } from '../components/ReplaceAssetFile';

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
      const asset = { id: 'asset-1', type: 'VIDEO' } as const;
      const { rerender } = render(<ReplaceAssetFile asset={asset} blockedReason={null} />, {
        wrapper: createWrapper(),
      });
      fireEvent.change(screen.getByLabelText('Choose replacement file'), {
        target: { files: [videoFile()] },
      });
      fireEvent.click(await screen.findByRole('button', { name: 'Replace file' }));
      expect(await screen.findByText('Processing the new video…')).toBeInTheDocument();
      rerender(<ReplaceAssetFile asset={asset} blockedReason="A file is still being processed." />);
      expect(screen.getByText('Processing the new video…')).toBeInTheDocument();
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
        await vi.advanceTimersByTimeAsync(3000);
      });
      expect(result.current.phase).toBe('processing');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000);
      });
      expect(result.current.phase).toBe('ready');
      expect(fetchAssetFile).toHaveBeenCalledTimes(2);
      expect(fetchAssetFile).toHaveBeenCalledWith('asset-1', 'file-2');
      expect(completeAssetFileUpload).toHaveBeenCalledTimes(1);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(9000);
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
        await vi.advanceTimersByTimeAsync(3000);
      });
      expect(result.current.phase).toBe('failed');
      expect(result.current.error).toBe('The file uploaded, but could not be processed.');
      expect(result.current.retryStep).toBe('replace');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(9000);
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
        await vi.advanceTimersByTimeAsync(3000);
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
        await vi.advanceTimersByTimeAsync(3000);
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
        await vi.advanceTimersByTimeAsync(3000);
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
        await vi.advanceTimersByTimeAsync(9000);
      });
      expect(fetchAssetFile).not.toHaveBeenCalled();
    });

    it('stops polling after the deadline and offers a status retry', async () => {
      fetchAssetFile.mockResolvedValue(processingFile);
      const { result } = renderHook(() => useAssetUpload(), { wrapper: createWrapper() });
      await selectVideo(result.current.chooseFile);
      vi.useFakeTimers();
      await act(async () => {
        await result.current.startUpload();
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10 * 60 * 1000 + 3000);
      });
      expect(result.current.phase).toBe('failed');
      expect(result.current.retryStep).toBe('status');
      expect(result.current.canRetry).toBe(true);
      expect(result.current.error).toContain('taking longer than expected');
      const calls = fetchAssetFile.mock.calls.length;
      await act(async () => {
        await vi.advanceTimersByTimeAsync(9000);
      });
      expect(fetchAssetFile).toHaveBeenCalledTimes(calls); // polling stopped
      expect(completeAssetFileUpload).toHaveBeenCalledTimes(1);

      // retry resumes polling with a fresh deadline
      await act(async () => {
        await result.current.retryUpload();
      });
      expect(result.current.phase).toBe('processing');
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
        await vi.advanceTimersByTimeAsync(3000);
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
        await vi.advanceTimersByTimeAsync(9000);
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
});
