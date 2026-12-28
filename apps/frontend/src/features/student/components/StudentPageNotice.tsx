import { ArrowLeft } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { pageClass, pageTitleClass } from './student-styles';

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
    <section className={pageClass} aria-labelledby="student-notice-title">
      <h1 id="student-notice-title" tabIndex={-1} className={pageTitleClass}>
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
