import { cva } from 'class-variance-authority';

export const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-colors select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 aria-busy:cursor-progress motion-reduce:transition-none',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary-dark',
        secondary:
          'border border-neutral-300 bg-white text-neutral-800 hover:border-neutral-400 hover:bg-neutral-100',
        ghost: 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900',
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
        lg: 'h-12 px-6 text-base',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);
