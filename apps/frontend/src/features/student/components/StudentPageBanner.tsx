/** Top of the main student pages: title, tips and one sentence, next to the robot in its own scene. */
import type { ReactNode } from 'react';
import { PageTips } from '@/components/ui/page-tips';
import { cn } from '@/lib/utils';
import { RobotShapes } from './StudentRobot';
import { pageTitleClass } from './student-styles';

const checklist = (
  <>
    {/* Clipboard with two things done and one to go */}
    <rect x="408" y="18" width="78" height="98" rx="8" className="fill-coral-500" />
    <rect x="416" y="28" width="62" height="80" rx="3" className="fill-white" />
    <rect x="431" y="11" width="32" height="15" rx="5" className="fill-secondary" />
    <g className="fill-teal-500">
      <circle cx="428" cy="46" r="7" />
      <circle cx="428" cy="68" r="7" />
    </g>
    <g
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="fill-none stroke-white"
    >
      <path d="M425 46l2.5 2.5 4-5M425 68l2.5 2.5 4-5" />
    </g>
    <circle cx="428" cy="90" r="6" strokeWidth="2" className="fill-none stroke-neutral-400" />
    <g className="fill-neutral-300">
      <rect x="441" y="43" width="29" height="6" rx="3" />
      <rect x="441" y="65" width="22" height="6" rx="3" />
      <rect x="441" y="87" width="26" height="6" rx="3" />
    </g>

    {/* Pencil leaning on the clipboard */}
    <g transform="rotate(-14 508 116)">
      <rect x="502" y="46" width="12" height="70" className="fill-blue-500" />
      <rect x="502" y="106" width="12" height="10" rx="2" className="fill-magenta-500" />
      <path d="M502 46l6-15 6 15z" className="fill-white" />
      <path d="M505.6 37l2.4-6 2.4 6z" className="fill-secondary" />
    </g>
  </>
);

const bookshelf = (
  <>
    <rect x="410" y="34" width="20" height="82" rx="3" className="fill-coral-500" />
    <rect x="410" y="48" width="20" height="6" className="fill-white" />
    <rect x="432" y="48" width="16" height="68" rx="3" className="fill-yellow-500" />
    <rect x="450" y="26" width="24" height="90" rx="3" className="fill-teal-500" />
    <rect x="450" y="40" width="24" height="6" className="fill-white" />
    <rect x="450" y="98" width="24" height="6" className="fill-white" />
    {/* Leans on the others */}
    <g transform="rotate(-14 494 116)">
      <rect x="484" y="40" width="18" height="76" rx="3" className="fill-magenta-500" />
      <rect x="484" y="54" width="18" height="6" className="fill-white" />
    </g>
  </>
);

const trophy = (
  <>
    <g strokeWidth="7" className="fill-none stroke-yellow-500">
      <path d="M424 34h-14c0 20 6 30 20 32M476 34h14c0 20-6 30-20 32" />
    </g>
    <path d="M420 22h60v22c0 24-12 38-30 38s-30-14-30-38z" className="fill-yellow-500" />
    <rect x="444" y="78" width="12" height="20" className="fill-yellow-600" />
    <rect x="426" y="96" width="48" height="20" rx="3" className="fill-secondary" />
    <path
      d="M450 31l4.5 9.200 10 1.500-7.200 7.100 1.700 10-9-4.700-9 4.700 1.700-10-7.200-7.100 10-1.500z"
      className="fill-white"
    />
    <g className="fill-white">
      <circle cx="404" cy="18" r="3.5" />
      <circle cx="500" cy="24" r="4" />
      <circle cx="510" cy="62" r="3" />
      <circle cx="392" cy="50" r="2.5" />
    </g>
  </>
);

/** The sidebar shows each page's icon on a tile of the same colour. */
const SCENES = {
  courses: {
    sky: 'bg-blue-200',
    hill: 'fill-blue-300',
    ground: 'fill-blue-500',
    picture: bookshelf,
  },
  assignments: {
    sky: 'bg-yellow-200',
    hill: 'fill-yellow-300',
    ground: 'fill-yellow-500',
    picture: checklist,
  },
  grades: {
    sky: 'bg-purple-200',
    hill: 'fill-purple-300',
    ground: 'fill-purple-500',
    picture: trophy,
  },
};

export function StudentPageBanner({
  scene,
  titleId,
  title,
  tips,
  children,
}: {
  scene: keyof typeof SCENES;
  titleId: string;
  title: string;
  tips: string[];
  /** One sentence. It may come later: its line keeps its height, so the page does not jump. */
  children: ReactNode;
}) {
  const { sky, hill, ground, picture } = SCENES[scene];
  return (
    <header
      className={cn(
        'relative isolate overflow-hidden rounded-lg border border-border text-neutral-900',
        sky,
      )}
    >
      <div className="p-4 sm:p-6 lg:flex lg:min-h-40 lg:max-w-3/5 lg:flex-col lg:justify-center">
        <div className="flex items-center gap-1">
          <h1 id={titleId} tabIndex={-1} className={pageTitleClass}>
            {title}
          </h1>
          <PageTips tips={tips} />
        </div>
        <p className="mt-1 min-h-6 text-base font-medium">{children}</p>
      </div>
      {/* Drawn like the course covers: the picture stays on the right and the ground fills the width.
          Below the text until there is room for both side by side. */}
      <svg
        viewBox="-1200 0 1800 128"
        preserveAspectRatio="xMaxYMax slice"
        aria-hidden="true"
        className="block h-24 w-full lg:absolute lg:inset-x-0 lg:bottom-0 lg:-z-10 lg:h-36"
      >
        <g className={hill}>
          <ellipse cx="-900" cy="156" rx="360" ry="58" />
          <ellipse cx="-330" cy="160" rx="370" ry="72" />
          <ellipse cx="210" cy="152" rx="230" ry="62" />
          <ellipse cx="600" cy="156" rx="240" ry="78" />
        </g>
        <rect x="-1200" y="116" width="1800" height="12" className={ground} />
        <g transform="translate(318 41) scale(1.6)">
          <RobotShapes lit />
        </g>
        {picture}
      </svg>
    </header>
  );
}
