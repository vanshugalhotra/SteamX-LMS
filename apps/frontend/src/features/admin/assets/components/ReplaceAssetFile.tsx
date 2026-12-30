import { useRef, useState } from 'react';
import { FileUp } from 'lucide-react';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { cardClass } from '@/components/ui/card-styles';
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
}

function describeAction(type: AssetDetail['type'], hasLiveFile: boolean): string {
  const kind = type === 'PDF' ? 'PDF' : type.toLowerCase();
  if (!hasLiveFile) return `Must be the same type (${kind}).`;
  return `Must be the same type (${kind}). It changes in every lesson and school that uses it. The current file stays live until the new one is ready.`;
}

export function ReplaceAssetFile({ asset, upload, blockedReason }: ReplaceAssetFileProps) {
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
    body = <p className="text-sm text-neutral-600">{blockedReason}</p>;
  } else if (phase === 'ready') {
    body = (
      <div className="space-y-3">
        <Alert variant="success">The new file is live.</Alert>
        <Button size="sm" variant="secondary" onClick={upload.reset}>
          Done
        </Button>
      </div>
    );
  } else if (phase === 'uploading') {
    body = (
      <div className="space-y-3">
        <div
          role="progressbar"
          aria-label="Upload progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={upload.progress}
          className="h-2 overflow-hidden rounded-full bg-neutral-200"
        >
          <div
            className="h-full rounded-full bg-primary"
            style={{ width: `${String(upload.progress)}%` }}
          />
        </div>
        <p className="text-sm text-neutral-600">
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
      <p className="text-sm text-neutral-600" role="status">
        {phase === 'preparing'
          ? 'Preparing the upload…'
          : phase === 'processing'
            ? 'Processing the new video… You can leave this page. Processing continues.'
            : 'Verifying the new file…'}
      </p>
    );
  } else {
    body = (
      <div className="space-y-3">
        {notice && <Alert variant="warning">{notice}</Alert>}
        {upload.fileError && <Alert>{upload.fileError}</Alert>}
        {phase === 'failed' && upload.error && <ActionError failure={upload.error} />}
        {file && validatedFile && (
          <p className="wrap-anywhere text-sm font-medium text-neutral-900">
            {file.name}{' '}
            <span className="font-normal text-neutral-600">({formatAssetSize(file.size)})</span>
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {phase === 'failed' && upload.canRetry && (
            <Button size="sm" onClick={() => void upload.retryUpload()}>
              {upload.retryStep === 'status' ? 'Retry status check' : 'Retry'}
            </Button>
          )}
          {phase !== 'failed' && file && validatedFile && (
            <Button
              size="sm"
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
            disabled={upload.fileSelectionDisabled}
            onClick={() => inputRef.current?.click()}
          >
            <FileUp aria-hidden="true" />
            {file ? 'Choose another file' : hasLiveFile ? 'Choose replacement file' : 'Choose file'}
          </Button>
        </div>
        {upload.isValidating && <p className="text-sm text-neutral-600">Checking the file…</p>}
      </div>
    );
  }

  return (
    <section aria-labelledby="asset-replace-title" aria-live="polite" className={cardClass}>
      <h2 id="asset-replace-title" className="text-lg font-semibold">
        {hasLiveFile ? 'Replace file' : 'Upload a new file'}
      </h2>
      {asset.type !== 'PPTX' && (
        <p className="mt-1 text-sm text-neutral-600">{describeAction(asset.type, hasLiveFile)}</p>
      )}
      <input
        ref={inputRef}
        type="file"
        className="sr-only"
        tabIndex={-1}
        aria-label="Choose replacement file"
        accept={ASSET_ACCEPT[asset.type]}
        onChange={onPick}
      />
      <div className="mt-4">{body}</div>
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
    </section>
  );
}
