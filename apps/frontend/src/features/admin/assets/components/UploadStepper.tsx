import { Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AssetUploadPhase, AssetUploadRetryStep } from '../hooks/use-asset-upload';

const UPLOAD_STEPS = [
  { title: 'Choose a file', description: 'An image, PDF or video' },
  { title: 'Upload', description: 'Keep this page open' },
  { title: 'Processing', description: 'Videos can take up to 2 hours' },
  { title: 'Ready', description: 'You can add it to lessons' },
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

/** The way from file to library. Only beside the form: below it, the form's own progress is enough. */
export function UploadStepper({ phase, retryStep }: UploadStepperProps) {
  const activeStep = getActiveStep(phase, retryStep);

  return (
    <section
      aria-labelledby="upload-steps-title"
      className="relative overflow-hidden rounded-3xl bg-teal-500 p-6 pb-24 text-neutral-900 max-xl:hidden"
    >
      <span
        aria-hidden="true"
        className="absolute -right-10 -bottom-14 size-36 rounded-full bg-coral-500"
      />
      <span
        aria-hidden="true"
        className="absolute right-24 -bottom-6 size-16 rounded-full bg-yellow-500"
      />
      <h2 id="upload-steps-title" className="relative text-lg font-semibold">
        From upload to ready
      </h2>
      <ol className="relative mt-5">
        {UPLOAD_STEPS.map((step, index) => {
          const complete = phase === 'ready' || index < activeStep;
          const current = index === activeStep && phase !== 'ready';
          // A failed status check says nothing about the file itself.
          const failed = phase === 'failed' && current && retryStep !== 'status';
          return (
            <li
              key={step.title}
              aria-current={current ? 'step' : undefined}
              className="relative flex items-start gap-3 pb-6 last:pb-0"
            >
              {index < UPLOAD_STEPS.length - 1 && (
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute top-9 bottom-0 left-4 w-0.5 -translate-x-1/2',
                    complete ? 'bg-neutral-900' : 'bg-neutral-900/25',
                  )}
                />
              )}
              <span
                aria-hidden="true"
                className={cn(
                  'grid size-8 shrink-0 place-items-center rounded-full border-2 text-sm font-semibold',
                  failed
                    ? 'border-danger bg-danger text-white'
                    : complete
                      ? 'border-neutral-900 bg-neutral-900 text-white'
                      : current
                        ? 'border-yellow-500 bg-yellow-500'
                        : 'border-neutral-900/50',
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
              <span className="min-w-0">
                <span className="block text-sm font-semibold">
                  {failed ? `${step.title} failed` : step.title}
                  {complete && <span className="sr-only"> (done)</span>}
                </span>
                <span className="block text-xs">{step.description}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
