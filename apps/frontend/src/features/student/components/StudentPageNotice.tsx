import { ArrowLeft } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';

/** Replaces a whole page that can't be shown. Pass onRetry only when trying again can help. */
export function StudentPageNotice({
  title,
  message,
  back,
  onRetry,
}: {
  title: string;
  message: string;
  back: { label: string; to: string };
  onRetry?: () => void;
}) {
  return (
    <section className="space-y-4" aria-labelledby="student-notice-title">
      <h1
        id="student-notice-title"
        tabIndex={-1}
        className="wrap-break-word text-[22px] font-semibold text-brand-navy"
      >
        {title}
      </h1>
      <Alert variant={onRetry ? 'error' : 'info'}>{message}</Alert>
      <div className="flex flex-wrap gap-3">
        {onRetry && <Button onClick={onRetry}>Try again</Button>}
        <ButtonLink to={back.to} variant="secondary">
          <ArrowLeft className="size-4" aria-hidden="true" />
          {back.label}
        </ButtonLink>
      </div>
    </section>
  );
}
