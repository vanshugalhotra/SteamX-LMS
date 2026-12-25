import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { controlClass } from './control-styles';

/** Native select styled like Input (accessible by default). */
export function Select({ className, ...props }: ComponentProps<'select'>) {
  return (
    <select
      className={cn(
        controlClass,
        'h-11 w-auto appearance-none select-chevron pr-10 pl-3',
        className,
      )}
      {...props}
    />
  );
}
