import { cva } from 'class-variance-authority';

const primary = 'bg-primary text-primary-foreground hover:bg-primary-dark';
const secondary =
  'border border-neutral-300 bg-white text-neutral-800 hover:border-neutral-400 hover:bg-neutral-100';

export const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-colors select-none outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 aria-busy:cursor-progress motion-reduce:transition-none',
  {
    variants: {
      variant: {
        default: primary,
        secondary,
        ghost: 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900',
        danger: 'bg-danger text-white hover:bg-danger-ink',
        dangerOutline:
          'border border-danger/40 bg-white text-danger-ink hover:border-danger hover:bg-danger-tint',
        // Navy (wordmark) fill: the main action on coloured header panels, where blue would clash.
        brand: 'bg-secondary text-secondary-foreground hover:bg-secondary/90',
        // Legacy names still used by pages; they map onto the variants above.
        outline: secondary,
        dark: secondary,
        coralOutline: secondary,
        neo: secondary,
      },
      size: {
        sm: 'h-9 px-3 text-sm',
        default: 'h-11 px-4 text-sm',
        lg: 'h-12 px-6 text-base',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);
