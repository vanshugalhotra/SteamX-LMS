import type { ReactNode } from 'react';
import type { AvatarTone } from '@/components/ui/avatar-tones';
import { cn } from '@/lib/utils';

/**
 * Decorative scene on top of a live preview or a card. The sides are cut to fit, so anything passed as
 * children should stay near the middle (x 340 to 460, standing on y 116).
 */
export function PreviewCover({ tone, children }: { tone: AvatarTone; children?: ReactNode }) {
  return (
    <svg
      viewBox="0 0 800 128"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      className={cn('block h-32 w-full', tone.tint)}
    >
      <g className={tone.hill}>
        <ellipse cx="210" cy="152" rx="230" ry="62" />
        <ellipse cx="600" cy="156" rx="240" ry="78" />
      </g>
      <g className="fill-white">
        <path d="M290 50a7 7 0 0 1 2-14 11 11 0 0 1 21-2 8 8 0 0 1 3 16z" />
        <path d="M492 38a6 6 0 0 1 2-12 9 9 0 0 1 17-2 7 7 0 0 1 3 14z" />
      </g>

      {/* A pile of books with an apple on top. */}
      <rect x="484" y="106" width="58" height="10" rx="2" className={tone.solid} />
      <rect x="490" y="96" width="48" height="10" rx="2" className="fill-white" />
      <rect x="486" y="86" width="52" height="10" rx="2" className="fill-neutral-700" />
      <path d="M512 72q1-7 7-8-1 7-7 8z" className="fill-teal-500" />
      <circle cx="512" cy="79" r="7" className="fill-coral-500" />

      {children}
      <rect y="116" width="800" height="12" className={tone.ground} />
    </svg>
  );
}
