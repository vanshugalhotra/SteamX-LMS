import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface PreviewDetail {
  icon: LucideIcon;
  /** Read by screen readers in place of the icon. */
  label: string;
  value: string;
  /** Shown while the value is empty. */
  placeholder: string;
}

/** The lines of a live preview, one icon each. */
export function PreviewDetails({ details, tint }: { details: PreviewDetail[]; tint: string }) {
  return (
    <dl className="space-y-3 px-5 pt-4 pb-5">
      {details.map(({ icon: Icon, label, value, placeholder }) => (
        <div key={label} className="flex min-w-0 items-center gap-3">
          <dt className={cn('grid size-10 shrink-0 place-items-center rounded-lg', tint)}>
            <Icon className="size-5 text-neutral-800" strokeWidth={1.75} aria-hidden="true" />
            <span className="sr-only">{label}</span>
          </dt>
          <dd
            className={cn(
              'min-w-0 wrap-anywhere text-sm',
              value.trim() ? 'font-medium text-neutral-900' : 'text-neutral-500',
            )}
          >
            {value.trim() || placeholder}
          </dd>
        </div>
      ))}
    </dl>
  );
}
