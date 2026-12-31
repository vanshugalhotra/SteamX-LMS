import { Lock } from 'lucide-react';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';

/** A value that can't be changed any more, shown among the fields that can. */
export function LockedField({
  label,
  value,
  help,
}: {
  label: string;
  value: string;
  help?: string;
}) {
  return (
    <FormField label={label} help={help}>
      {(aria) => (
        <div className="relative">
          <Input {...aria} value={value} title={value} readOnly className="truncate pr-10" />
          <Lock
            className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-neutral-500"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </div>
      )}
    </FormField>
  );
}
