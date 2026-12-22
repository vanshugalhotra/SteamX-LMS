import { cn } from '@/lib/utils';
import logoMark from '@/assets/steamx-mark.png';
import logoWordmark from '@/assets/steamx-wordmark.png';

interface LogoProps {
  className?: string;
  markClassName?: string;
  accent?: 'white' | 'teal';
  variant?: 'compact' | 'wordmark';
  /** Mark + wordmark size for the default lockup. */
  size?: 'md' | 'lg';
}

export function Logo({
  className,
  markClassName,
  accent = 'teal',
  variant = 'wordmark',
  size = 'md',
}: LogoProps) {
  if (variant === 'compact') {
    return (
      <span className={cn('inline-flex items-center', className)}>
        <img
          className={cn('size-12 object-contain sm:size-14', markClassName)}
          src={logoMark}
          alt=""
        />
        <img
          className="-ml-4 h-auto w-28 object-contain sm:w-36"
          src={logoWordmark}
          alt="SteamX, Curiosity to Creation"
        />
      </span>
    );
  }

  if (accent === 'teal') {
    return (
      <span className={cn('inline-flex items-center', className)}>
        <img
          className="h-auto w-52 max-w-full object-contain"
          src={logoWordmark}
          alt="SteamX, Curiosity to Creation"
        />
      </span>
    );
  }

  return (
    <span className={cn('inline-flex items-center', className)}>
      <img
        className={cn('object-contain', size === 'lg' ? 'size-20' : 'size-12')}
        src={logoMark}
        alt=""
      />
      <img
        className={cn('h-auto object-contain', size === 'lg' ? '-ml-6 w-60' : '-ml-4 w-36')}
        src={logoWordmark}
        alt="SteamX, Curiosity to Creation"
      />
    </span>
  );
}
