import { Alert } from '@/components/ui/alert';
import { useSameNameUser } from '../queries';

interface SameNameWarningProps {
  role: 'teacher' | 'student';
  schoolId: string;
  name: string;
}

/** Warns about a likely duplicate account. It never blocks saving. */
export function SameNameWarning({ role, schoolId, name }: SameNameWarningProps) {
  const match = useSameNameUser(role, schoolId, name);
  if (!match) return null;

  return (
    <Alert variant="warning" className="mb-4">
      {match.name} ({match.steamxId}) is already in this school. Is this the same person? Duplicates
      can’t be merged, and only unused accounts can be deleted.
    </Alert>
  );
}
