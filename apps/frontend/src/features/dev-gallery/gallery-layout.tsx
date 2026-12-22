/** Small layout pieces used only by the dev gallery. */
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function GallerySection({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-6 space-y-6">
      <header>
        <h2 id={`${id}-title`} className="text-xl font-semibold">
          {title}
        </h2>
        {description && <p className="mt-1 max-w-2xl text-sm text-neutral-600">{description}</p>}
      </header>
      {children}
    </section>
  );
}

export function Demo({
  title,
  children,
  className,
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className="rounded-lg border border-border bg-white">
      <h3 className="border-b border-border px-4 py-3 font-sans text-sm font-medium text-neutral-800">
        {title}
      </h3>
      <div className={cn('p-4 sm:p-6', className)}>{children}</div>
    </div>
  );
}

/** One labelled cell in a row of states. */
export function State({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col items-start gap-2">
      <span className="text-xs text-neutral-500">{label}</span>
      {children}
    </div>
  );
}

export function StateGrid({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5', className)}>
      {children}
    </div>
  );
}
