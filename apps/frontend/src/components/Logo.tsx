import { cn } from '@/lib/utils';
import logoMark from '@/assets/steamx-mark.png';
import logoWordmark from '@/assets/steamx-wordmark.png';

interface LogoProps {
  className?: string;
  markClassName?: string;
  accent?: 'white' | 'teal';
  variant?: 'compact' | 'wordmark';
}

export function Logo({
  className,
  markClassName,
  accent = 'teal',
  variant = 'wordmark',
}: LogoProps) {
  if (variant === 'compact') {
    return (
      <span className={cn('inline-flex items-center', className)}>
        <img
          className={cn('size-10 object-contain sm:size-12', markClassName)}
          src={logoMark}
          alt=""
        />
        <img
          className="ml-1.5 h-auto w-28 object-contain sm:w-36"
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
      <img className="size-12 object-contain" src={logoMark} alt="" />
      <img
        className="ml-1.5 h-auto w-36 object-contain"
        src={logoWordmark}
        alt="SteamX, Curiosity to Creation"
      />
    </span>
  );
}
