import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { ActionFailure } from '@/components/ui/error-state';
import { fetchAssetFile } from '../api/api';
import { AssetPutError, putAssetFile } from '../api/put-asset-file';
import {
  AssetUploadValidationError,
  validateAssetUploadFile,
  type ValidatedAssetFile,
} from '../config/upload-validation';
import { ASSET_TITLE_MAX_LENGTH } from '../config/assets.config';
import { fileFailureMessage } from '../model/asset-rules';
import type { AssetType, AssetUploadRequest } from '../model/types';
import {
  assetKeys,
  useCompleteAssetFileUpload,
  useCreateAsset,
  useDeleteAsset,
  useRequestAssetFileUpload,
} from '../queries';

interface UseAssetUploadOptions {
  /** Replace the file of this asset instead of creating a new asset. */
  existingAsset?: { id: string; type: AssetType };
}

export type AssetUpload = ReturnType<typeof useAssetUpload>;

export type AssetUploadPhase =
  'idle' | 'preparing' | 'uploading' | 'completing' | 'processing' | 'ready' | 'failed';
export type AssetUploadRetryStep = 'create' | 'replace' | 'complete' | 'status';

// The server checks videos every 30 seconds and fails them after 2 hours, so this always ends.
const PROCESSING_POLL_INTERVAL_MS = 10_000;

const FINALIZATION_FAILED =
  'The file was uploaded, but final verification did not finish. Retry finalization.';

function titleFromFilename(filename: string): string {
  return filename
    .replace(/\.[^.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .trim()
    .slice(0, ASSET_TITLE_MAX_LENGTH);
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

function getPutFailureMessage(error: unknown): string {
  if (error instanceof AssetPutError) {
    if (error.status === 403) {
      return 'The upload link may have expired. Retry to request a fresh link.';
    }
    if (error.status === 412) {
      return 'This upload link has already been used. Retry to request a fresh link.';
    }
    if (error.status !== undefined) {
      return 'The storage service rejected the upload. Retry to request a fresh upload link.';
    }
    return "We couldn't reach file storage. Check your connection and retry to request a fresh upload link.";
  }
  return 'The upload could not be completed. Retry to request a fresh upload link.';
}

export function useAssetUpload({ existingAsset }: UseAssetUploadOptions = {}) {
  const queryClient = useQueryClient();
  const createAsset = useCreateAsset();
  const requestFile = useRequestAssetFileUpload();
  const completeFile = useCompleteAssetFileUpload();
  const deleteAsset = useDeleteAsset();
  const isReplacement = Boolean(existingAsset);
  const putTask = useRef<{ abort: () => void } | null>(null);
  const unmounted = useRef(false);
  /** The last title taken from a filename; any other title was typed by the admin. */
  const autoTitle = useRef('');
  const validationRun = useRef(0);
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [validatedFile, setValidatedFile] = useState<ValidatedAssetFile | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isValidating, setIsValidating] = useState(false);
  const [phase, setPhase] = useState<AssetUploadPhase>('idle');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<ActionFailure | null>(null);
  const [retryStep, setRetryStep] = useState<AssetUploadRetryStep>('create');
  const [uploadRequest, setUploadRequest] = useState<AssetUploadRequest | null>(null);

  /** Leaving the page now would stop the upload. */
  const uploading = phase === 'preparing' || phase === 'uploading' || phase === 'completing';
  const busy =
    isValidating ||
    uploading ||
    phase === 'processing' ||
    phase === 'ready' ||
    createAsset.isPending ||
    requestFile.isPending ||
    completeFile.isPending;
  const fileSelectionDisabled =
    busy || (phase === 'failed' && (retryStep === 'complete' || retryStep === 'status'));
  const titleDisabled = busy || Boolean(uploadRequest);
  const canRetry = phase === 'failed' && Boolean(error ?? uploadRequest);

  useEffect(() => {
    unmounted.current = false;
    return () => {
      unmounted.current = true;
      putTask.current?.abort();
      validationRun.current += 1;
    };
  }, []);

  const showUploadSuccess = useCallback(() => {
    setPhase('ready');
    toast.success(isReplacement ? 'File replaced' : 'Asset uploaded and ready');
  }, [isReplacement]);

  const processingAssetId = uploadRequest?.asset.id;
  const processingFileId = uploadRequest?.file.id;
  useEffect(() => {
    if (phase !== 'processing' || !processingAssetId || !processingFileId) return;

    let cancelled = false;
    let timer: number;

    const poll = async () => {
      try {
        const result = await fetchAssetFile(processingAssetId, processingFileId);
        if (cancelled) return;
        if (result.status === 'READY' || result.status === 'FAILED') {
          void queryClient.invalidateQueries({ queryKey: assetKeys.all });
          if (result.status === 'READY') {
            showUploadSuccess();
          } else {
            setRetryStep('replace');
            setPhase('failed');
            setError(fileFailureMessage(result.lastError));
          }
          return;
        }
        timer = window.setTimeout(() => void poll(), PROCESSING_POLL_INTERVAL_MS);
      } catch (statusError) {
        if (cancelled) return;
        setRetryStep('status');
        setPhase('failed');
        setError({ error: statusError, context: 'Could not check file processing status.' });
      }
    };

    timer = window.setTimeout(() => void poll(), PROCESSING_POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [phase, processingAssetId, processingFileId, queryClient, showUploadSuccess]);

  const chooseFile = async (selected: File | undefined) => {
    if (!selected || fileSelectionDisabled) return;
    const currentRun = ++validationRun.current;
    const retryingExistingAsset =
      phase === 'failed' && retryStep === 'replace' && uploadRequest !== null;
    if (phase === 'failed' && !retryingExistingAsset) {
      setUploadRequest(null);
      setPhase('idle');
      setProgress(0);
    }
    setFile(selected);
    setValidatedFile(null);
    setFileError(null);
    setError(null);
    setIsValidating(true);

    const expectedType = retryingExistingAsset ? uploadRequest.asset.type : existingAsset?.type;

    try {
      const validated = await validateAssetUploadFile(selected);
      if (validationRun.current !== currentRun) return;
      if (expectedType !== undefined && validated.type !== expectedType) {
        setFileError('The file must be the same type as the asset. Choose another file or cancel.');
        return;
      }
      setValidatedFile(validated);
      // On a retry the asset is already saved under its title.
      if (!retryingExistingAsset) {
        const previousAutoTitle = autoTitle.current;
        const nextAutoTitle = titleFromFilename(selected.name);
        autoTitle.current = nextAutoTitle;
        setTitle((current) =>
          current.trim() === '' || current === previousAutoTitle ? nextAutoTitle : current,
        );
      }
    } catch (validationError) {
      if (validationRun.current !== currentRun) return;
      setFileError(
        validationError instanceof AssetUploadValidationError
          ? validationError.message
          : 'The selected file could not be validated. Choose it again.',
      );
    } finally {
      if (validationRun.current === currentRun) setIsValidating(false);
    }
  };

  /** The file and title stay, so the upload can be started again. */
  const handleCancelled = (assetId: string) => {
    setUploadRequest(null);
    setRetryStep('create');
    setProgress(0);
    setPhase('idle');
    toast.info('Upload cancelled');
    // Only a new asset is removed; a replacement must never delete the asset it belongs to.
    // If this fails, the server's cleanup removes the unfinished asset later.
    if (!isReplacement) deleteAsset.mutate(assetId);
  };

  const finishUpload = async (request: AssetUploadRequest) => {
    if (!file) return;
    // The admin left while the upload was being prepared.
    if (unmounted.current) {
      handleCancelled(request.asset.id);
      return;
    }
    const expiry = Date.parse(request.upload.expiresAt);
    if (!Number.isFinite(expiry) || expiry <= Date.now()) {
      setRetryStep('replace');
      setPhase('failed');
      setError('The upload link is invalid or expired. Retry to request a fresh link.');
      return;
    }

    setProgress(0);
    setPhase('uploading');
    setError(null);
    const task = putAssetFile(request.upload, file, setProgress);
    putTask.current = task;

    try {
      await task.promise;
    } catch (putError) {
      if (isAbortError(putError)) {
        handleCancelled(request.asset.id);
        return;
      }
      setRetryStep('replace');
      setPhase('failed');
      setError(getPutFailureMessage(putError));
      return;
    } finally {
      putTask.current = null;
    }

    setPhase('completing');
    setProgress(100);
    try {
      const result = await completeFile.mutateAsync({
        id: request.asset.id,
        fileId: request.file.id,
      });
      if (result.status === 'READY') {
        showUploadSuccess();
        return;
      }
      if (result.status === 'FAILED') {
        setRetryStep('replace');
        setPhase('failed');
        setError(fileFailureMessage(result.lastError));
        return;
      }
      if (result.status === 'PROCESSING') {
        setPhase('processing');
        return;
      }

      setRetryStep('complete');
      setPhase('failed');
      setError('The file was uploaded but is not ready yet. Retry finalization.');
    } catch (completionError) {
      setRetryStep('complete');
      setPhase('failed');
      setError({ error: completionError, context: FINALIZATION_FAILED });
    }
  };

  const requestReplacement = async () => {
    const assetId = uploadRequest?.asset.id ?? existingAsset?.id;
    if (!file || !validatedFile || assetId === undefined) return;
    setPhase('preparing');
    setError(null);
    try {
      const request = await requestFile.mutateAsync({
        id: assetId,
        body: {
          filename: file.name,
          mimeType: validatedFile.mimeType,
          sizeBytes: file.size,
        },
      });
      setUploadRequest(request);
      await finishUpload(request);
    } catch (requestError) {
      setRetryStep('replace');
      setPhase('failed');
      setError({ error: requestError, context: 'Could not prepare a new upload.' });
    }
  };

  const startUpload = async () => {
    if (!file || !validatedFile || busy) return;
    if (existingAsset) {
      await requestReplacement();
      return;
    }
    const normalizedTitle = title.trim();
    if (!normalizedTitle) {
      setError('Enter a title for this asset.');
      return;
    }
    setError(null);
    setPhase('preparing');

    try {
      const request = await createAsset.mutateAsync({
        title: normalizedTitle,
        type: validatedFile.type,
        filename: file.name,
        mimeType: validatedFile.mimeType,
        sizeBytes: file.size,
      });
      setUploadRequest(request);
      await finishUpload(request);
    } catch (createError) {
      setRetryStep('create');
      setPhase('failed');
      setError({ error: createError, context: 'Could not prepare the asset upload.' });
    }
  };

  const retryUpload = async () => {
    if (busy) return;
    if (retryStep === 'status' && uploadRequest) {
      setError(null);
      setPhase('processing');
      return;
    }
    if (retryStep === 'complete' && uploadRequest) {
      setPhase('completing');
      setError(null);
      try {
        const result = await completeFile.mutateAsync({
          id: uploadRequest.asset.id,
          fileId: uploadRequest.file.id,
        });
        if (result.status === 'READY') {
          showUploadSuccess();
        } else if (result.status === 'FAILED') {
          setRetryStep('replace');
          setPhase('failed');
          setError(fileFailureMessage(result.lastError));
        } else if (result.status === 'PROCESSING') {
          setPhase('processing');
        } else {
          setPhase('failed');
          setError('The file is not ready yet. Retry finalization.');
        }
      } catch (completionError) {
        setPhase('failed');
        setError({ error: completionError, context: FINALIZATION_FAILED });
      }
      return;
    }
    if (uploadRequest) {
      await requestReplacement();
      return;
    }
    await startUpload();
  };

  const cancelUpload = () => {
    putTask.current?.abort();
  };

  const reset = () => {
    putTask.current?.abort();
    validationRun.current += 1;
    setTitle('');
    setFile(null);
    setValidatedFile(null);
    setFileError(null);
    setIsValidating(false);
    setPhase('idle');
    setProgress(0);
    setError(null);
    setRetryStep('create');
    setUploadRequest(null);
  };

  const removeSelectedFile = () => {
    validationRun.current += 1;
    setFile(null);
    setValidatedFile(null);
    setFileError(null);
    setIsValidating(false);
  };

  return {
    title,
    setTitle,
    file,
    validatedFile,
    fileError,
    isValidating,
    phase,
    progress,
    error,
    setError,
    retryStep,
    assetId: uploadRequest?.asset.id,
    uploading,
    busy,
    fileSelectionDisabled,
    titleDisabled,
    canRetry,
    chooseFile,
    removeSelectedFile,
    startUpload,
    retryUpload,
    cancelUpload,
    reset,
  };
}
