import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface ContactFormSectionProps {
  number: number;
  title: string;
  accent: 'teal' | 'yellow' | 'coral' | 'magenta' | 'navy';
  children: ReactNode;
}

const accents = {
  teal: 'bg-brand-secondary text-brand-navy',
  yellow: 'bg-brand-accent text-brand-navy',
  coral: 'bg-brand-primary text-white',
  magenta: 'bg-brand-tertiary text-white',
  navy: 'bg-brand-navy text-white',
};

export function ContactFormSection({
  number,
  title,
  accent,
  children,
}: ContactFormSectionProps) {
  return (
    <section className="border-b-2 border-dashed border-coral-200 pb-6 last:border-0 last:pb-0">
      <h2 className="mb-4 flex items-center gap-3 text-lg font-semibold">
        <span
          aria-hidden="true"
          className={cn(
            'grid size-8 flex-none place-items-center rounded-full border-2 border-ink text-sm font-bold',
            accents[accent],
          )}
        >
          {number}
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}
