import type { ReactNode } from 'react';

/** A form with a preview or overview that stays in sight beside it on wide screens. */
export function FormColumns({
  aside,
  asideLabel,
  children,
}: {
  aside: ReactNode;
  asideLabel?: string;
  children: ReactNode;
}) {
  return (
    <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,2.1fr)_minmax(20rem,0.9fr)]">
      <div className="min-w-0 space-y-6">{children}</div>
      <aside
        aria-label={asideLabel}
        className="min-w-0 space-y-4 xl:sticky xl:top-23 xl:max-h-[calc(100dvh-6.75rem)] xl:self-start xl:overflow-y-auto"
      >
        {aside}
      </aside>
    </div>
  );
}
