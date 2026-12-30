import { cn } from '@/lib/utils';
import type { SchoolPalette } from '../config/school-palettes';

// Both scenes are wider than the space they get, so only their sides are cut and the building stays
// whole. The banner scene keeps the building on the right and leaves room for text on the left.
const SCENES = {
  card: { viewBox: '0 0 800 128', preserveAspectRatio: 'xMidYMax slice' },
  banner: { viewBox: '-1200 0 1800 128', preserveAspectRatio: 'xMaxYMax slice' },
} as const;

/** Decorative school building. The flag is up while the school is active. */
export function SchoolIllustration({
  palette,
  active,
  scene = 'card',
  className,
}: {
  palette: SchoolPalette;
  active: boolean;
  scene?: keyof typeof SCENES;
  className?: string;
}) {
  return (
    <svg
      {...SCENES[scene]}
      aria-hidden="true"
      className={cn('block w-full', palette.tint, className)}
    >
      <g className={palette.hill}>
        <ellipse cx="-900" cy="156" rx="360" ry="58" />
        <ellipse cx="-330" cy="160" rx="370" ry="72" />
        <ellipse cx="210" cy="152" rx="230" ry="62" />
        <ellipse cx="600" cy="156" rx="240" ry="78" />
      </g>
      <g className="fill-white">
        <path d="M340 50a7 7 0 0 1 2-14 11 11 0 0 1 21-2 8 8 0 0 1 3 16z" />
        <path d="M462 38a6 6 0 0 1 2-12 9 9 0 0 1 17-2 7 7 0 0 1 3 14z" />
      </g>

      <g className="fill-neutral-600">
        <rect x="298" y="96" width="3" height="22" />
        <rect x="492" y="98" width="3" height="20" />
        <rect x="517" y="92" width="3" height="26" />
      </g>
      <g className={palette.tree}>
        <circle cx="299.5" cy="88" r="15" />
        <circle cx="493.5" cy="94" r="11" />
        <circle cx="518.5" cy="84" r="16" />
      </g>

      {active && (
        <>
          <rect x="399" y="10" width="2" height="30" className="fill-neutral-900" />
          <path d="M401 11h22l-5 6.5 5 6.5h-22z" className={palette.flag} />
        </>
      )}

      <rect x="330" y="74" width="140" height="43" className="fill-white" />
      <rect x="325" y="67" width="150" height="8" rx="2" className={palette.roof} />
      <rect x="374" y="60" width="52" height="57" className="fill-white" />
      <path d="M367 63l33-27 33 27z" className={palette.roof} />
      <circle cx="400" cy="54" r="5" className="fill-white" />
      <g className={palette.window}>
        <rect x="338" y="84" width="11" height="16" rx="1" />
        <rect x="356" y="84" width="11" height="16" rx="1" />
        <rect x="433" y="84" width="11" height="16" rx="1" />
        <rect x="451" y="84" width="11" height="16" rx="1" />
        <rect x="383" y="71" width="12" height="13" rx="1" />
        <rect x="405" y="71" width="12" height="13" rx="1" />
      </g>
      <path d="M391 117V99a9 9 0 0 1 18 0v18z" className="fill-neutral-900" />
      <rect x="-1200" y="116" width="2000" height="12" className={palette.ground} />
    </svg>
  );
}
