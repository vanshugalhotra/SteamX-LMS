import { Alert } from '@/components/ui/alert';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { useSameTitleAsset } from '../queries';

/** Warns about a likely duplicate. It never blocks the upload. */
export function SameTitleWarning({ title }: { title: string }) {
  const match = useSameTitleAsset(useDebouncedValue(title.trim()));
  if (!match) return null;
  return (
    <Alert variant="warning">Another asset has this title. Add a detail to tell them apart.</Alert>
  );
}
