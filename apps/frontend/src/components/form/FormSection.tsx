import type { ReactNode } from 'react';
import { useId } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/** A titled group of fields inside a form card. */
export function FormSection({
  title,
  description,
  icon: Icon,
  iconClass = 'bg-primary-tint',
  children,
}: {
  title: string;
  description?: string;
  /** Shown on a small tile before the title. */
  icon?: LucideIcon;
  /** Background of that tile. */
  iconClass?: string;
  children: ReactNode;
}) {
  const titleId = useId();

  return (
    <div
      role="group"
      aria-labelledby={titleId}
      data-form-section
      // The line only separates two sections: the save bar below draws its own.
      className="min-w-0 border-border pb-2 [[data-form-section]+&]:border-t [[data-form-section]+&]:pt-6"
    >
      <div className={cn('flex items-center gap-3', Icon ? 'mb-5' : 'mb-4')}>
        {Icon && (
          <span
            aria-hidden="true"
            className={cn('grid size-10 shrink-0 place-items-center rounded-lg', iconClass)}
          >
            <Icon className="size-5 text-neutral-800" strokeWidth={1.75} />
          </span>
        )}
        <div className="min-w-0">
          <h2 id={titleId} className="font-sans text-base font-semibold text-neutral-900">
            {title}
          </h2>
          {description && <p className="mt-0.5 text-sm text-neutral-600">{description}</p>}
        </div>
      </div>
      {children}
    </div>
  );
}
