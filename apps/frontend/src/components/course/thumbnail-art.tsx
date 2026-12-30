/**
 * The picture on each course thumbnail. Keep the main object between x 340 and 460, standing on
 * y 116: covers are cut at the sides to fit, so only the middle is always visible.
 */
import type { ReactNode } from 'react';
import type { CourseThumbnailKey } from './course-thumbnails';

type Art = (props: { solid: string }) => ReactNode;

const Robot: Art = ({ solid }) => (
  <>
    {/* A gear: the dashes are its teeth. */}
    <g className="fill-none stroke-white">
      <circle cx="312" cy="94" r="18" strokeWidth="7" strokeDasharray="7.07" />
      <circle cx="312" cy="94" r="11" strokeWidth="9" />
    </g>
    <rect x="398.5" y="20" width="3" height="16" className="fill-neutral-800" />
    <circle cx="400" cy="17" r="6" className="fill-yellow-500" />
    <rect x="361" y="46" width="78" height="16" rx="5" className="fill-neutral-800" />
    <rect x="368" y="32" width="64" height="42" rx="11" className={solid} />
    <rect x="376" y="40" width="48" height="26" rx="8" className="fill-white" />
    <g className="fill-neutral-900">
      <circle cx="389" cy="50" r="3.5" />
      <circle cx="411" cy="50" r="3.5" />
      <path d="M392 57h16a8 5 0 0 1-16 0z" />
    </g>
    <rect x="361" y="80" width="9" height="24" rx="4.5" className="fill-neutral-800" />
    <rect x="430" y="80" width="9" height="24" rx="4.5" className="fill-neutral-800" />
    <rect x="382" y="100" width="11" height="16" className="fill-neutral-800" />
    <rect x="407" y="100" width="11" height="16" className="fill-neutral-800" />
    <rect x="374" y="77" width="52" height="30" rx="8" className={solid} />
    <circle cx="400" cy="92" r="7" className="fill-white" />
  </>
);

const Rocket: Art = ({ solid }) => (
  <>
    <Stars />
    <path d="M378 66l-18 22v16l18-11z" className={solid} />
    <path d="M422 66l18 22v16l-18-11z" className={solid} />
    <path d="M389 96h22l-11 20z" className="fill-yellow-500" />
    <path
      d="M400 8c16 14 23 35 23 54 0 11-2 21-5 30h-36c-3-9-5-19-5-30 0-19 7-40 23-54z"
      className="fill-white"
    />
    <path d="M400 8c9 8 15 18 19 29h-38c4-11 10-21 19-29z" className={solid} />
    <circle cx="400" cy="56" r="10" className="fill-neutral-800" />
    <circle cx="400" cy="56" r="6" className="fill-blue-300" />
    <rect x="386" y="92" width="28" height="6" rx="2" className="fill-neutral-800" />
    <g className="fill-white">
      <ellipse cx="376" cy="114" rx="18" ry="8" />
      <ellipse cx="424" cy="114" rx="18" ry="8" />
      <ellipse cx="400" cy="117" rx="16" ry="7" />
    </g>
  </>
);

const Flask: Art = ({ solid }) => (
  <>
    <circle cx="312" cy="98" r="18" className="fill-white" />
    <rect x="307" y="68" width="10" height="16" className="fill-white" />
    <rect x="303" y="64" width="18" height="5" rx="2" className="fill-neutral-800" />
    <path d="M298 98h28a14 14 0 0 1-28 0z" className="fill-teal-500" />

    <path d="M387 20h26v34l31 52q5 10-6 10h-76q-11 0-6-10l31-52z" className="fill-white" />
    <path d="M373 78h54l12 22q5 11-4 11h-70q-9 0-4-11z" className={solid} />
    <rect x="381" y="14" width="38" height="8" rx="3" className="fill-neutral-800" />
    <g className="fill-white">
      <circle cx="388" cy="97" r="5" />
      <circle cx="408" cy="88" r="4" />
      <circle cx="417" cy="102" r="3" />
    </g>
    <g className={solid}>
      <circle cx="398" cy="66" r="4" />
      <circle cx="405" cy="50" r="3" />
    </g>
  </>
);

const Plant: Art = ({ solid }) => (
  <>
    <circle cx="314" cy="42" r="15" className="fill-yellow-500" />
    <path d="M398 40h5v46h-5z" className="fill-neutral-800" />
    <path d="M399 70c-6-22-26-30-48-28 4 20 22 34 48 28z" className={solid} />
    <path d="M402 52c4-24 24-36 50-34-2 22-22 38-50 34z" className={solid} />
    <path d="M374 88h52l-7 28h-38z" className="fill-coral-500" />
    <rect x="368" y="81" width="64" height="11" rx="3" className="fill-neutral-800" />
  </>
);

const Planet: Art = ({ solid }) => (
  <>
    <Stars />
    <circle cx="308" cy="86" r="9" className="fill-yellow-500" />
    {/* The ring goes behind the planet, then its front half is drawn again on top. */}
    <g transform="rotate(-16 400 60)">
      <ellipse
        cx="400"
        cy="60"
        rx="58"
        ry="15"
        strokeWidth="7"
        className="fill-none stroke-white"
      />
      <circle cx="400" cy="60" r="37" className={solid} />
      <g className="fill-white/35">
        <circle cx="388" cy="41" r="7" />
        <circle cx="411" cy="36" r="4" />
        <circle cx="408" cy="87" r="5" />
      </g>
      <path d="M342 60a58 15 0 0 0 116 0" strokeWidth="7" className="fill-none stroke-white" />
    </g>
  </>
);

const Palette: Art = ({ solid }) => (
  // Moved left, so the brush stays clear of the menu button on narrow cards.
  <g transform="translate(-14 0)">
    <g transform="rotate(24 480 80)">
      <rect x="477" y="52" width="7" height="62" rx="3" className="fill-neutral-800" />
      <path d="M476 52c-3-12 2-18 4.5-26 3 8 7.5 14 4.5 26z" className={solid} />
    </g>
    <path
      d="M400 18c-36 0-62 21-62 50 0 26 22 45 48 45 11 0 14-7 11-14-4-10 3-17 13-17h22c18 0 30-10 30-28 0-22-28-36-62-36z"
      className="fill-white"
    />
    <circle cx="364" cy="52" r="8.5" className="fill-yellow-500" />
    <circle cx="387" cy="37" r="8.5" className={solid} />
    <circle cx="414" cy="37" r="8.5" className="fill-teal-500" />
    <circle cx="437" cy="53" r="8.5" className="fill-blue-500" />
    <circle cx="362" cy="78" r="8.5" className="fill-coral-500" />
  </g>
);

const Laptop: Art = ({ solid }) => (
  <>
    <circle cx="323" cy="104" r="7" strokeWidth="4" className="fill-none stroke-white" />
    <rect x="298" y="92" width="24" height="24" rx="4" className="fill-white" />

    <rect x="348" y="26" width="104" height="76" rx="7" className="fill-neutral-800" />
    <rect x="355" y="33" width="90" height="62" rx="3" className="fill-white" />
    <g strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" className="fill-none">
      <path d="M382 50l-14 14 14 14M418 50l14 14-14 14" className="stroke-blue-500" />
      <path d="M405 47l-10 34" className="stroke-yellow-500" />
    </g>
    <path d="M336 102h128l5 9q2 5-5 5H336q-7 0-5-5z" className={solid} />
    <rect x="386" y="102" width="28" height="5" rx="2" className="fill-neutral-800" />
  </>
);

const Bulb: Art = ({ solid }) => (
  <>
    <g strokeWidth="5" strokeLinecap="round" className="fill-none stroke-white">
      <path d="M352 52h-14M448 52h14M364 18l-9-9M436 18l9-9M362 84l-10 8M438 84l10 8" />
    </g>
    <path
      d="M400 14a36 36 0 0 1 21 65c-4 4-6 7-6 12h-30c0-5-2-8-6-12a36 36 0 0 1 21-65z"
      className={solid}
    />
    <path
      d="M392 91V62l8 7 8-7v29"
      strokeWidth="4"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="fill-none stroke-neutral-800"
    />
    <path
      d="M376 48a25 25 0 0 1 14-20"
      strokeWidth="5"
      strokeLinecap="round"
      className="fill-none stroke-white"
    />
    <g className="fill-neutral-800">
      <rect x="384" y="91" width="32" height="8" rx="3" />
      <rect x="387" y="101" width="26" height="7" rx="3" />
      <path d="M392 110h16l-3 6h-10z" />
    </g>
  </>
);

function Stars() {
  return (
    <g className="fill-white">
      <circle cx="336" cy="30" r="3.5" />
      <circle cx="300" cy="48" r="2.5" />
      <circle cx="350" cy="70" r="2.5" />
      <circle cx="470" cy="34" r="3" />
      <circle cx="500" cy="60" r="3.5" />
      <circle cx="456" cy="16" r="2" />
    </g>
  );
}

export const THUMBNAIL_ART: Record<CourseThumbnailKey, Art> = {
  robot: Robot,
  rocket: Rocket,
  flask: Flask,
  plant: Plant,
  planet: Planet,
  palette: Palette,
  laptop: Laptop,
  bulb: Bulb,
};
