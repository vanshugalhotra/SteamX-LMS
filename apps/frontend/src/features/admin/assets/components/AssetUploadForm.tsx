import { useRef, useState, type SyntheticEvent } from 'react';
import { useNavigate } from 'react-router';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { Button } from '@/components/ui/button';
import { cardClass } from '@/components/ui/card-styles';
import { ListPageHeader } from '@/components/list/ListPageHeader';
import { ActionError } from '@/components/ui/error-state';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { PATHS } from '@/lib/paths';
import { ASSET_TITLE_MAX_LENGTH, UPLOAD_LEAVE_TEXT } from '../config/assets.config';
import { useAssetUpload } from '../hooks/use-asset-upload';
import { AssetFileField } from './AssetFileField';
import { SameTitleWarning } from './SameTitleWarning';
import { UploadDone } from './UploadDone';
import { UploadProgress } from './UploadProgress';
import { UploadStepper } from './UploadStepper';

const RETRY_LABELS = {
  create: 'Retry upload',
  replace: 'Retry upload',
  complete: 'Retry verification',
  status: 'Retry status check',
} as const;

export function AssetUploadForm() {
  const navigate = useNavigate();
  const formRef = useRef<HTMLFormElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const [submitted, setSubmitted] = useState(false);
  const upload = useAssetUpload();
  const { title, file, validatedFile, phase, retryStep, busy, uploading } = upload;
  const hasTitle = title.trim() !== '';
  // The server carries on without this page, also when checking its status failed.
  const processingOnServer =
    phase === 'processing' || (phase === 'failed' && retryStep === 'status');

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    if (!file || !validatedFile) {
      formRef.current?.querySelector<HTMLInputElement>('input[type=file]')?.focus();
    } else if (!hasTitle) {
      titleRef.current?.focus();
    } else {
      void upload.startUpload();
    }
  };

  return (
    <div className="min-w-0 space-y-6">
      {/* An upload in progress always has a file, so leaving during it asks too. */}
      <UnsavedChangesGuard
        when={phase !== 'ready' && !processingOnServer && (hasTitle || file !== null)}
        {...(uploading ? UPLOAD_LEAVE_TEXT : {})}
      />

      <ListPageHeader
        title="Upload asset"
        description="Add an image, PDF or video to the library, then use it in any lesson."
      >
        <UploadStepper phase={phase} retryStep={retryStep} />
      </ListPageHeader>

      {phase === 'ready' && upload.assetId !== undefined ? (
        <UploadDone
          assetId={upload.assetId}
          title={title.trim()}
          onUploadAnother={() => {
            setSubmitted(false);
            upload.reset();
          }}
        />
      ) : (
        <form ref={formRef} noValidate onSubmit={submit} className={cardClass}>
          {upload.error && <ActionError failure={upload.error} className="mb-5" />}
          <UploadProgress upload={upload} />

          <AssetFileField
            upload={upload}
            missingError={submitted && !file ? 'Choose a file to upload.' : undefined}
          />

          <FormField
            label="Asset title"
            required
            help="Be specific, such as “Grade 8 Robotics – Sensors”. This is what you search for when building lessons."
            error={submitted && !hasTitle ? 'Enter a title.' : undefined}
          >
            {(control) => (
              <Input
                {...control}
                ref={titleRef}
                value={title}
                maxLength={ASSET_TITLE_MAX_LENGTH}
                required
                autoComplete="off"
                disabled={upload.titleDisabled}
                onChange={(event) => {
                  upload.setTitle(event.target.value);
                }}
                placeholder="Filled in from the file name"
              />
            )}
          </FormField>
          {!upload.titleDisabled && <SameTitleWarning title={title} />}

          <div className="mt-3 flex flex-wrap justify-end gap-3 border-t border-border pt-4 max-sm:*:flex-1">
            {phase === 'uploading' ? (
              <Button type="button" variant="secondary" onClick={upload.cancelUpload}>
                Cancel upload
              </Button>
            ) : (
              <Button
                type="button"
                variant="secondary"
                disabled={busy && !processingOnServer}
                onClick={() => void navigate(PATHS.admin.assets, { replace: true })}
              >
                {processingOnServer ? 'Back to library' : 'Cancel'}
              </Button>
            )}
            {upload.canRetry && (
              <Button
                type="button"
                disabled={busy || !validatedFile}
                onClick={() => void upload.retryUpload()}
              >
                {RETRY_LABELS[retryStep]}
              </Button>
            )}
            {(phase === 'idle' || phase === 'preparing' || phase === 'completing') && (
              <Button type="submit" loading={phase !== 'idle'} disabled={busy}>
                {phase === 'preparing'
                  ? 'Preparing…'
                  : phase === 'completing'
                    ? 'Checking…'
                    : 'Upload asset'}
              </Button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
