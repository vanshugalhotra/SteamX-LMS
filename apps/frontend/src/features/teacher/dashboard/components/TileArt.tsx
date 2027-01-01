/** Small pictures for the summary tiles. Decorative: the tile's text says what it is. */
import type { ReactNode } from 'react';

function Art({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className="size-full">
      {children}
    </svg>
  );
}

const lines = (x: number, y: number) => (
  <g className="fill-neutral-300">
    <rect x={x} y={y} width="22" height="3.5" rx="1.75" />
    <rect x={x} y={y + 8} width="22" height="3.5" rx="1.75" />
    <rect x={x} y={y + 16} width="13" height="3.5" rx="1.75" />
  </g>
);

/** Handed-in papers with a tick. */
export const GradingTileArt = () => (
  <Art>
    <rect
      x="8"
      y="8"
      width="34"
      height="44"
      rx="5"
      transform="rotate(-9 25 30)"
      className="fill-coral-300"
    />
    <rect x="16" y="8" width="36" height="46" rx="5" className="fill-white" />
    {lines(23, 17)}
    <circle cx="46" cy="46" r="14" className="fill-coral-500" />
    <path
      d="M39.500 46.500l4.500 4.500 8.500-9"
      className="fill-none stroke-white"
      strokeWidth="4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Art>
);

/** Three students. */
export const StudentsTileArt = () => (
  <Art>
    <circle cx="14" cy="27" r="8" className="fill-yellow-500" />
    <path d="M2 54c0-18 24-18 24 0z" className="fill-yellow-500" />
    <circle cx="50" cy="27" r="8" className="fill-teal-500" />
    <path d="M38 54c0-18 24-18 24 0z" className="fill-teal-500" />
    <circle cx="32" cy="23" r="12" className="fill-magenta-500 stroke-white" strokeWidth="3" />
    <path d="M14 57c0-27 36-27 36 0z" className="fill-magenta-500 stroke-white" strokeWidth="3" />
    <g className="fill-white">
      <circle cx="28" cy="22" r="1.750" />
      <circle cx="36" cy="22" r="1.750" />
    </g>
    <path
      d="M28 27q4 3 8 0"
      className="fill-none stroke-white"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </Art>
);

/** A calendar page and a clock. */
export const DueTileArt = () => (
  <Art>
    <rect x="6" y="10" width="44" height="42" rx="6" className="fill-white" />
    <path d="M12 10h32a6 6 0 0 1 6 6v7H6v-7a6 6 0 0 1 6-6z" className="fill-blue-500" />
    <g className="fill-neutral-800">
      <rect x="15" y="5" width="4" height="11" rx="2" />
      <rect x="37" y="5" width="4" height="11" rx="2" />
    </g>
    <g className="fill-neutral-300">
      <rect x="13" y="30" width="7" height="6" rx="1.500" />
      <rect x="24" y="30" width="7" height="6" rx="1.500" />
      <rect x="35" y="30" width="7" height="6" rx="1.500" />
      <rect x="13" y="40" width="7" height="6" rx="1.500" />
    </g>
    <circle cx="46" cy="46" r="14" className="fill-yellow-500 stroke-white" strokeWidth="3" />
    <path
      d="M46 39v7l5 3"
      className="fill-none stroke-neutral-900"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Art>
);

/** An unfinished page and a pencil. */
export const DraftsTileArt = () => (
  <Art>
    <rect x="10" y="7" width="38" height="50" rx="6" className="fill-white" />
    {lines(17, 17)}
    <rect
      x="17"
      y="42"
      width="22"
      height="8"
      rx="2"
      className="fill-none stroke-neutral-400"
      strokeWidth="1.500"
      strokeDasharray="3 3"
    />
    <g transform="rotate(40 47 33)">
      <rect x="42" y="10" width="10" height="36" className="fill-yellow-500" />
      <rect x="42" y="6" width="10" height="7" rx="2" className="fill-coral-500" />
      <path d="M42 46h10l-5 11z" className="fill-yellow-200" />
      <path d="M45 52.600l2 4.400 2-4.400z" className="fill-neutral-900" />
    </g>
  </Art>
);
