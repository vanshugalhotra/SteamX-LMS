import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { cardClass } from './card-styles';

/** White surface with the standard border. Borders, not shadows, separate content. */
export function Card({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn(cardClass, className)} {...props} />;
}
