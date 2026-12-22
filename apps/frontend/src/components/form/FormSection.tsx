import type { ReactNode } from 'react';
import { useId } from 'react';

/** A titled group of fields inside a form card. */
export function FormSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const titleId = useId();

  return (
    <div
      role="group"
      aria-labelledby={titleId}
      className="min-w-0 border-b border-border pb-2 not-first:pt-6 last:border-b-0"
    >
      <div className="mb-4">
        <h2 id={titleId} className="font-sans text-base font-semibold text-neutral-900">
          {title}
        </h2>
        {description && <p className="mt-0.5 text-sm text-neutral-600">{description}</p>}
      </div>
      {children}
    </div>
  );
}
