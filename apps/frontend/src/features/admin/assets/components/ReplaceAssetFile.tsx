import { useRef, useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ActionError } from '@/components/ui/error-state';
import {
  ASSET_ACCEPT,
  formatAssetSize,
  formatUploadProgress,
  UPLOAD_LEAVE_TEXT,
} from '../config/assets.config';
import type { AssetUpload } from '../hooks/use-asset-upload';
import { replacementNotice } from '../model/asset-rules';
import type { AssetDetail } from '../model/types';
import { ReplaceFileDialog } from './ReplaceFileDialog';

interface ReplaceAssetFileProps {
  asset: Pick<AssetDetail, 'type' | 'title' | 'file' | 'replacement' | 'usedIn'>;
  upload: AssetUpload;
  blockedReason: string | null;
  /** True while the asset is being renamed. */
  disabled: boolean;
}

function describeAction(type: AssetDetail['type'], hasLiveFile: boolean): string {
  if (type === 'PPTX') return 'PPTX uploads are no longer supported.';
  const kind = type === 'PDF' ? 'PDF' : type.toLowerCase();
  if (!hasLiveFile) return `Must be the same type (${kind}).`;
  return `Must be the same type (${kind}). It changes in every lesson and every school that uses it. The current file stays live until the new one is ready.`;
}

export function ReplaceAssetFile({
  asset,
  upload,
  blockedReason,
  disabled,
}: ReplaceAssetFileProps) {
  const [confirming, setConfirming] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const { phase, file, validatedFile } = upload;
  const hasLiveFile = asset.file?.status === 'READY';
  const actionLabel = hasLiveFile ? 'Replace file' : 'Upload file';
  const notice = phase === 'idle' ? replacementNotice(asset.replacement) : null;
  const working = phase === 'preparing' || phase === 'completing' || phase === 'processing';

  const onPick = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0];
    event.target.value = '';
    void upload.chooseFile(selected);
  };

  let body;
  if (blockedReason && phase === 'idle') {
    body = <p className="text-[11px] text-gray-600">{blockedReason}</p>;
  } else if (phase === 'ready') {
    body = (
      <div className="space-y-2" role="status">
        <p className="text-xs font-semibold">The new file is live.</p>
        <Button size="sm" variant="secondary" onClick={upload.reset}>
          Done
        </Button>
      </div>
    );
  } else if (phase === 'uploading') {
    body = (
      <div className="space-y-2">
        <div
          role="progressbar"
          aria-label="Upload progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={upload.progress}
          className="h-2 overflow-hidden rounded-full bg-gray-200"
        >
          <div
            className="h-full rounded-full bg-teal-500"
            style={{ width: `${String(upload.progress)}%` }}
          />
        </div>
        <p className="text-[11px] text-gray-600">
          {file && formatUploadProgress(file.size, upload.progress)}. Keep this page open until the
          upload finishes.
        </p>
        <Button size="sm" variant="secondary" onClick={upload.cancelUpload}>
          Cancel
        </Button>
      </div>
    );
  } else if (working) {
    body = (
      <p className="text-xs text-gray-600" role="status">
        {phase === 'preparing'
          ? 'Preparing the upload…'
          : phase === 'processing'
            ? 'Processing the new video… You can leave this page. Processing continues.'
            : 'Verifying the new file…'}
      </p>
    );
  } else {
    body = (
      <div className="space-y-2">
        {notice && <Alert variant="warning">{notice}</Alert>}
        {upload.fileError && <Alert>{upload.fileError}</Alert>}
        {phase === 'failed' && upload.error && <ActionError failure={upload.error} />}
        {file && validatedFile && (
          <p className="truncate text-xs">
            {file.name} <span className="text-gray-600">({formatAssetSize(file.size)})</span>
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {phase === 'failed' && upload.canRetry && (
            <Button size="sm" disabled={disabled} onClick={() => void upload.retryUpload()}>
              {upload.retryStep === 'status' ? 'Retry status check' : 'Retry'}
            </Button>
          )}
          {phase !== 'failed' && file && validatedFile && (
            <Button
              size="sm"
              disabled={disabled}
              onClick={() => {
                if (hasLiveFile) setConfirming(true);
                else void upload.startUpload();
              }}
            >
              {actionLabel}
            </Button>
          )}
          <Button
            size="sm"
            variant="secondary"
            disabled={disabled || upload.fileSelectionDisabled}
            onClick={() => inputRef.current?.click()}
          >
            {file ? 'Choose another file' : hasLiveFile ? 'Choose replacement file' : 'Choose file'}
          </Button>
        </div>
        {upload.isValidating && <p className="text-[11px] text-gray-600">Checking the file…</p>}
      </div>
    );
  }

  return (
    <div className="flex items-start gap-3 rounded-2xl bg-white p-3 shadow-sm" aria-live="polite">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gray-100">
        <ArrowLeftRight className="size-4 text-foreground" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="text-xs font-semibold">
          {hasLiveFile ? 'Replace file' : 'Upload a new file'}
        </h3>
        <p className="mt-0.5 mb-2 text-[11px] text-gray-600">
          {describeAction(asset.type, hasLiveFile)}
        </p>
        <input
          ref={inputRef}
          type="file"
          className="sr-only"
          tabIndex={-1}
          aria-label="Choose replacement file"
          accept={ASSET_ACCEPT[asset.type]}
          onChange={onPick}
        />
        {body}
        {/* Mounted only while uploading: the router allows one guard, and Rename has its own. */}
        {upload.uploading && <UnsavedChangesGuard when {...UPLOAD_LEAVE_TEXT} />}
        {file && (
          <ReplaceFileDialog
            open={confirming}
            asset={asset}
            file={file}
            onConfirm={() => {
              setConfirming(false);
              void upload.startUpload();
            }}
            onCancel={() => {
              setConfirming(false);
            }}
          />
        )}
      </div>
    </div>
  );
}
