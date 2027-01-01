import { ProgressBar } from '@/components/ui/progress-bar';
import { Spinner } from '@/components/ui/spinner';
import { formatUploadProgress } from '../config/assets.config';
import type { AssetUpload, AssetUploadPhase } from '../hooks/use-asset-upload';

const TEXT: Partial<Record<AssetUploadPhase, { title: string; note: string }>> = {
  preparing: { title: 'Getting ready to upload…', note: 'Keep this page open.' },
  uploading: {
    title: 'Uploading your file…',
    note: 'Keep this page open until the upload finishes.',
  },
  completing: { title: 'Checking your file…', note: 'Keep this page open. This takes a moment.' },
  processing: {
    title: 'Processing your video…',
    note: 'You can leave this page. Processing continues and can take up to 2 hours.',
  },
};

export function UploadProgress({ upload }: { upload: AssetUpload }) {
  const { phase, file, progress } = upload;
  const text = TEXT[phase];
  const sending = phase === 'uploading';

  return (
    <>
      {/* Always mounted, so screen readers hear each step, but not every percent. */}
      <p role="status" className="sr-only">
        {text?.title}
      </p>
      {text && (
        <div className="mb-5 rounded-lg border border-primary/20 bg-primary-tint p-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            {!sending && <Spinner />}
            <p aria-hidden="true" className="font-semibold text-primary-dark">
              {text.title}
            </p>
            {sending && file && (
              <p className="ml-auto text-neutral-700 tabular-nums">
                {formatUploadProgress(file.size, progress)}
              </p>
            )}
          </div>
          {sending && (
            <ProgressBar label="File upload progress" value={progress} className="mt-3 bg-white" />
          )}
          <p className="mt-2 text-sm text-neutral-700">{text.note}</p>
        </div>
      )}
    </>
  );
}
