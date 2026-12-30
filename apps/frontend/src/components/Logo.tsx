import { cn } from '@/lib/utils';
import logoLockup from '@/assets/steamx-lockup-transparent.webp';

interface LogoProps {
  /** Set a width here; the height follows the logo's own proportions. */
  className?: string;
  /** Shows only the symbol from the lg breakpoint, for the collapsed sidebar. */
  collapsed?: boolean;
}

/**
 * The client's logo: steamx-lockup.png with only its white background removed. Do not redraw,
 * recolour, stretch or animate it, except for the quarter turn on hover when collapsed. The
 * frame crops the file's empty margin (or, when collapsed, everything but the symbol).
 * The wordmark is navy, so never place it on a dark surface.
 */
export function Logo({ className, collapsed = false }: LogoProps) {
  return (
    <span
      className={cn(
        'relative block aspect-4/1 w-46 shrink-0 overflow-hidden',
        className,
        collapsed &&
          'transition-transform duration-500 ease-out motion-reduce:transition-none lg:aspect-square lg:w-12 lg:motion-safe:hover:rotate-90',
      )}
    >
      <img
        src={logoLockup}
        alt="SteamX, Curiosity to Creation"
        width={1086}
        height={362}
        className={cn(
          'absolute top-[-22%] left-[-4%] h-auto w-[108.6%] max-w-none',
          collapsed && 'lg:top-[-14.75%] lg:left-[-14.39%] lg:w-[390.6%]',
        )}
      />
    </span>
  );
}
