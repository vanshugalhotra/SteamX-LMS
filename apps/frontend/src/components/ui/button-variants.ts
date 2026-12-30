import { cva } from 'class-variance-authority';

export const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-[color,background-color,border-color,translate] select-none active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:not-aria-busy:opacity-50 aria-disabled:pointer-events-none aria-disabled:not-aria-busy:opacity-50 aria-busy:opacity-80 motion-reduce:transition-none motion-reduce:active:translate-y-0 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:stroke-[1.75]',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground shadow-xs hover:bg-primary-dark',
        secondary:
          'border border-neutral-300 bg-white text-neutral-800 hover:border-primary hover:bg-primary-tint hover:text-primary-dark',
        ghost: 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900',
        // Everyday action repeated in rows, such as Edit in a table.
        ghostPrimary: 'text-primary hover:bg-primary-tint hover:text-primary-dark',
        danger: 'bg-danger text-white hover:bg-danger-ink',
        dangerOutline:
          'border border-danger/40 bg-white text-danger-ink hover:border-danger hover:bg-danger-tint',
        // Navy (wordmark) fill: the main action on coloured header panels, where blue would clash.
        brand: 'bg-secondary text-secondary-foreground hover:bg-secondary/90',
      },
      size: {
        // Compact with a mouse, 44px for fingers.
        sm: 'h-9 pointer-coarse:min-h-11 px-3 text-sm',
        default: 'h-11 px-4 text-sm',
        lg: 'h-12 px-6 text-base [&_svg]:size-5',
        // Square, for a lone icon. Needs an aria-label.
        icon: 'size-9 pointer-coarse:size-11',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);
