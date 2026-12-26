import { Alert } from '@/components/ui/alert';

/** Shown under a due date field. `dueAt` is the field's local date and time. */
export function PastDueWarning({ dueAt }: { dueAt: string }) {
  if (!dueAt || new Date(dueAt) >= new Date()) return null;
  return (
    <Alert variant="warning" className="mb-4">
      This date has passed. New submissions will be marked late.
    </Alert>
  );
}
