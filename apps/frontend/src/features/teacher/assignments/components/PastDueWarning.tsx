import { Alert } from '@/components/ui/alert';

/** Shown near a due date. Takes an ISO date or the local value of a date field. */
export function PastDueWarning({ dueAt }: { dueAt: string }) {
  if (!dueAt || new Date(dueAt) >= new Date()) return null;
  return (
    <Alert variant="warning" className="mb-4">
      This date has passed. New submissions will be marked late.
    </Alert>
  );
}
