import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** White surface with the standard border. Borders, not shadows, separate content. */
export function Card({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('rounded-lg border border-border bg-white p-4 sm:p-6', className)}
      {...props}
    />
  );
}
