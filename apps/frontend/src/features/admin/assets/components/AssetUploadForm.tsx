import { useRef, useState, type SyntheticEvent } from 'react';
import { FileUp, Type } from 'lucide-react';
import { useNavigate } from 'react-router';
import { FormSection } from '@/components/form/FormSection';
import { LivePreviewCard } from '@/components/form/LivePreviewCard';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cardClass } from '@/components/ui/card-styles';
import { ActionError } from '@/components/ui/error-state';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { PATHS } from '@/lib/paths';
import {
  ASSET_TITLE_MAX_LENGTH,
  FILE_STATUS_PRESENTATION,
  UPLOAD_LEAVE_TEXT,
} from '../config/assets.config';
import { useAssetUpload, type AssetUpload } from '../hooks/use-asset-upload';
import { AssetCardContent } from './AssetCardContent';
import { AssetFileField } from './AssetFileField';
import { SameTitleWarning } from './SameTitleWarning';
import { UploadBanner } from './UploadBanner';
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
    <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
      {/* An upload in progress always has a file, so leaving during it asks too. */}
      <UnsavedChangesGuard
        when={phase !== 'ready' && !processingOnServer && (hasTitle || file !== null)}
        {...(uploading ? UPLOAD_LEAVE_TEXT : {})}
      />

      <div className="min-w-0 space-y-6">
        <UploadBanner />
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

            <FormSection title="File" icon={FileUp} iconClass="bg-coral-200">
              <AssetFileField
                upload={upload}
                missingError={submitted && !file ? 'Choose a file to upload.' : undefined}
              />
            </FormSection>

            <FormSection title="Title" icon={Type} iconClass="bg-yellow-200">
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
            </FormSection>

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

      <div className="min-w-0 space-y-6">
        <AssetPreviewCard upload={upload} />
        <UploadStepper phase={phase} retryStep={retryStep} />
      </div>
    </div>
  );
}

/** The card as it will look in the library. */
function AssetPreviewCard({ upload }: { upload: AssetUpload }) {
  const { file, validatedFile, title, assetId } = upload;

  return (
    <LivePreviewCard note={assetId ? undefined : 'The colour is picked when the upload starts.'}>
      <AssetCardContent
        asset={{
          id: assetId ?? 'new',
          type: validatedFile?.type ?? 'IMAGE',
          status: 'ACTIVE',
          title: title.trim() || 'Your new asset',
          file:
            file && validatedFile
              ? {
                  originalFilename: file.name,
                  mimeType: validatedFile.mimeType,
                  sizeBytes: file.size,
                }
              : null,
        }}
        badges={<UploadBadge phase={upload.phase} retryStep={upload.retryStep} />}
      >
        {!validatedFile && (
          <p className="mt-1 text-sm text-neutral-500">Choose a file to see its details</p>
        )}
      </AssetCardContent>
    </LivePreviewCard>
  );
}

function UploadBadge({ phase, retryStep }: Pick<AssetUpload, 'phase' | 'retryStep'>) {
  if (phase === 'idle') return <Badge>New</Badge>;
  if (phase === 'preparing' || phase === 'uploading') {
    return (
      <Badge dot variant="info">
        Uploading
      </Badge>
    );
  }
  // A failed status check says nothing about the file itself.
  const failed = phase === 'failed' && retryStep !== 'status';
  const status = phase === 'ready' ? 'READY' : failed ? 'FAILED' : 'PROCESSING';
  const { label, variant } = FILE_STATUS_PRESENTATION[status];
  return (
    <Badge dot variant={variant}>
      {label}
    </Badge>
  );
}
