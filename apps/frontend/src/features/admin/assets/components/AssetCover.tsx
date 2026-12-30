import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { assetPalette } from '../config/asset-palettes';
import type { Asset, AssetType } from '../model/types';

type Art = (props: { solid: string }) => ReactNode;

// Keep the main object between x 340 and 460, standing on y 116: the sides are cut to fit.

/** A framed landscape with a second photo behind it. */
const Photo: Art = ({ solid }) => (
  <>
    <rect
      x="350"
      y="28"
      width="96"
      height="76"
      rx="6"
      transform="rotate(-9 398 66)"
      className="fill-neutral-800"
    />
    <rect x="346" y="28" width="108" height="88" rx="7" className="fill-white" />
    <rect x="354" y="36" width="92" height="72" rx="3" className="fill-neutral-100" />
    <circle cx="427" cy="54" r="9" className="fill-yellow-500" />
    <path d="M354 100l27-36q3-4 6 0l33 44h-63q-3 0-3-3z" className={solid} />
    <path d="M396 108l22-26q3-3 6 0l22 25q0 1-1 1z" className="fill-neutral-800" />
  </>
);

/** A film screen with a play button and a progress bar. */
const Video: Art = ({ solid }) => (
  <>
    <rect x="388" y="100" width="24" height="16" className="fill-neutral-700" />
    <rect x="370" y="111" width="60" height="5" rx="2.5" className="fill-neutral-800" />
    <rect x="334" y="18" width="132" height="86" rx="8" className="fill-neutral-800" />
    <rect x="341" y="25" width="118" height="72" rx="4" className="fill-white" />
    <circle cx="400" cy="55" r="21" className={solid} />
    <path
      d="M394 45.5q0-2.500 2.200-1.300l14.300 9q2 1.300 0 2.600l-14.300 9q-2.200 1.200-2.200-1.300z"
      className="fill-white"
    />
    <rect x="350" y="85" width="100" height="5" rx="2.5" className="fill-neutral-200" />
    <rect x="350" y="85" width="42" height="5" rx="2.5" className={solid} />
    <circle cx="392" cy="87.5" r="5" className="fill-neutral-800" />
  </>
);

/** A page with a folded corner, a heading and a small chart. */
const Document: Art = ({ solid }) => (
  <>
    <rect
      x="366"
      y="22"
      width="72"
      height="92"
      rx="6"
      transform="rotate(8 402 68)"
      className="fill-neutral-800"
    />
    <path d="M367 14h46l23 23v73q0 6-6 6h-63q-6 0-6-6V20q0-6 6-6z" className="fill-white" />
    <path d="M413 14l23 23h-18q-5 0-5-5z" className="fill-neutral-300" />
    <rect x="370" y="25" width="32" height="8" rx="3" className={solid} />
    <g className="fill-neutral-300">
      <rect x="370" y="44" width="56" height="4" rx="2" />
      <rect x="370" y="53" width="56" height="4" rx="2" />
      <rect x="370" y="62" width="38" height="4" rx="2" />
    </g>
    <rect x="372" y="90" width="11" height="16" rx="2" className="fill-neutral-800" />
    <rect x="388" y="82" width="11" height="24" rx="2" className={solid} />
    <rect x="404" y="75" width="11" height="31" rx="2" className="fill-neutral-800" />
  </>
);

const ART: Record<AssetType, Art> = {
  IMAGE: Photo,
  VIDEO: Video,
  PDF: Document,
  PPTX: Document,
};

// Both scenes are wider than the space they get, so only the sides are cut. The banner scene keeps
// the picture on the right and leaves room for text on the left.
const SCENES = {
  card: { viewBox: '0 0 800 128', preserveAspectRatio: 'xMidYMax slice' },
  banner: { viewBox: '-1200 0 1800 128', preserveAspectRatio: 'xMaxYMax slice' },
} as const;

interface AssetCoverProps {
  asset: Pick<Asset, 'id' | 'type' | 'status'>;
  scene?: keyof typeof SCENES;
  /** Set the height here; the width fills the parent. */
  className?: string;
}

/** Decorative: the picture shows the type, so always write the type next to it as well. */
export function AssetCover({ asset, scene = 'card', className }: AssetCoverProps) {
  const { sky, hill, solid } = assetPalette(asset);
  const Art = ART[asset.type];

  return (
    <svg
      {...SCENES[scene]}
      aria-hidden="true"
      className={cn('block w-full', sky, asset.status === 'ARCHIVED' && 'grayscale', className)}
    >
      <g className={hill}>
        <ellipse cx="-900" cy="156" rx="360" ry="58" />
        <ellipse cx="-330" cy="160" rx="370" ry="72" />
        <ellipse cx="210" cy="152" rx="230" ry="62" />
        <ellipse cx="600" cy="156" rx="240" ry="78" />
      </g>
      <g className="fill-white">
        <circle cx="306" cy="36" r="4" />
        <circle cx="320" cy="62" r="2.5" />
        <circle cx="488" cy="70" r="4" />
        <circle cx="502" cy="44" r="2.5" />
      </g>
      <rect x="-1200" y="116" width="2000" height="12" className={solid} />
      <Art solid={solid} />
    </svg>
  );
}
