import { Alert } from '@/components/ui/alert';
import { useSameTitleCourse } from '../queries';

/** Warns about a likely duplicate course. It never blocks saving. */
export function SameTitleWarning({ title }: { title: string }) {
  const match = useSameTitleCourse(title);
  if (!match) return null;
  return (
    <Alert variant="warning" className="mb-4">
      A course with this title already exists.
    </Alert>
  );
}
