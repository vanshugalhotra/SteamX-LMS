import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { controlClass, readOnlyClass } from './control-styles';

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(controlClass, readOnlyClass, 'min-h-24 px-3 py-2.5', className)}
      {...props}
    />
  );
}
