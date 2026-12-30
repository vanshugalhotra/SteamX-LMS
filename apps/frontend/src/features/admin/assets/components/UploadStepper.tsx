import { Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AssetUploadPhase, AssetUploadRetryStep } from '../hooks/use-asset-upload';

const UPLOAD_STEPS = [
  { title: 'Choose a file', description: 'Image, PDF or video' },
  { title: 'Upload', description: 'Keep this page open' },
  { title: 'Processing', description: 'Up to 2 hours for videos' },
  { title: 'Ready', description: 'Add it to lessons' },
];

function getActiveStep(phase: AssetUploadPhase, retryStep: AssetUploadRetryStep): number {
  if (phase === 'preparing' || phase === 'uploading') return 1;
  if (phase === 'completing' || phase === 'processing') return 2;
  if (phase === 'ready') return 3;
  if (phase === 'failed') return retryStep === 'complete' || retryStep === 'status' ? 2 : 1;
  return 0;
}

interface UploadStepperProps {
  phase: AssetUploadPhase;
  retryStep: AssetUploadRetryStep;
}

/** Where the upload is, for the page banner. Too long for a phone, where the form's own progress is enough. */
export function UploadStepper({ phase, retryStep }: UploadStepperProps) {
  const activeStep = getActiveStep(phase, retryStep);

  return (
    <ol aria-label="Upload steps" className="flex gap-x-6 max-sm:hidden">
      {UPLOAD_STEPS.map((step, index) => {
        const complete = phase === 'ready' || index < activeStep;
        const current = index === activeStep && phase !== 'ready';
        // A failed status check says nothing about the file itself.
        const failed = phase === 'failed' && current && retryStep !== 'status';
        return (
          <li
            key={step.title}
            aria-current={current ? 'step' : undefined}
            className="flex items-center gap-3 text-sm xl:items-start"
          >
            <span
              aria-hidden="true"
              className={cn(
                'grid size-7 shrink-0 place-items-center rounded-full border-2 text-xs font-semibold',
                failed
                  ? 'border-danger bg-danger text-white'
                  : complete
                    ? 'border-brand-navy bg-brand-navy text-white'
                    : current
                      ? 'border-brand-navy bg-yellow-500'
                      : 'border-brand-navy/60',
              )}
            >
              {complete ? (
                <Check className="size-4" strokeWidth={2.5} />
              ) : failed ? (
                <X className="size-4" strokeWidth={2.5} />
              ) : (
                index + 1
              )}
            </span>
            <span>
              <span className="block font-semibold">
                {failed ? `${step.title} failed` : step.title}
                {complete && <span className="sr-only"> (done)</span>}
              </span>
              <span className="block text-xs max-xl:hidden">{step.description}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
