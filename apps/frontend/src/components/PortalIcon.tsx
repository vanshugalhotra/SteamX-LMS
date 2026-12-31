import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type IconName =
  | 'dashboard'
  | 'schools'
  | 'classes'
  | 'teachers'
  | 'students'
  | 'admins'
  | 'resets'
  | 'courses'
  | 'assets'
  | 'curriculum'
  | 'deliveries'
  | 'assignments'
  | 'subscriptions'
  | 'grades'
  | 'audit';

const CAP = 'M2 9l10-5 10 5-10 5z';
const SHIELD = 'M12 3l8 3v6c0 4.5-3.2 7.5-8 9-4.8-1.5-8-4.5-8-9V6z';
const BOOK = 'M12 6c-2-1.5-5-2-9-2v14c4 0 7 .5 9 2 2-1.5 5-2 9-2V4c-4 0-7 .5-9 2z';

const box = (x: number, y: number, width: number, height: number, rx: number) => (
  <rect x={x} y={y} width={width} height={height} rx={rx} />
);

const ICONS: Record<IconName, { fill: string; accent: ReactNode; lines: ReactNode }> = {
  dashboard: {
    fill: 'fill-logo-orange',
    accent: box(3, 3, 8, 10, 2),
    lines: (
      <>
        {box(3, 3, 8, 10, 2)}
        {box(13, 3, 8, 6, 2)}
        {box(13, 11, 8, 10, 2)}
        {box(3, 15, 8, 6, 2)}
      </>
    ),
  },
  schools: {
    fill: 'fill-logo-blue',
    accent: box(5, 10, 14, 10, 1),
    lines: (
      <>
        <path d="M3 10l9-6.5 9 6.5" />
        {box(5, 10, 14, 10, 1)}
        {box(10, 14, 4, 6, 1)}
      </>
    ),
  },
  classes: {
    fill: 'fill-logo-yellow',
    accent: box(3, 4, 18, 12, 2),
    lines: (
      <>
        {box(3, 4, 18, 12, 2)}
        <path d="M7 8.5h6M7 12h4M9 20l3-4 3 4" />
      </>
    ),
  },
  teachers: {
    fill: 'fill-logo-red',
    accent: <path d={CAP} />,
    lines: (
      <>
        <path d={CAP} />
        <path d="M6 11.5V16c0 1.6 2.7 3 6 3s6-1.4 6-3v-4.5M22 9v5" />
      </>
    ),
  },
  students: {
    fill: 'fill-logo-cyan',
    accent: <circle cx="12" cy="8" r="3.6" />,
    lines: (
      <>
        <circle cx="12" cy="8" r="3.6" />
        <path d="M5 20c0-4 3-6 7-6s7 2 7 6" />
      </>
    ),
  },
  admins: {
    fill: 'fill-logo-magenta',
    accent: <path d={SHIELD} />,
    lines: (
      <>
        <path d={SHIELD} />
        <path d="M8.5 12l2.5 2.5 4.5-5" />
      </>
    ),
  },
  resets: {
    fill: 'fill-logo-orange',
    accent: box(5, 11, 14, 10, 3),
    lines: (
      <>
        {box(5, 11, 14, 10, 3)}
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </>
    ),
  },
  courses: {
    fill: 'fill-logo-blue',
    accent: <path d={BOOK} />,
    lines: (
      <>
        <path d={BOOK} />
        <path d="M12 6v14" />
      </>
    ),
  },
  assets: {
    fill: 'fill-logo-yellow',
    accent: <circle cx="8.5" cy="9.5" r="3.4" />,
    lines: (
      <>
        {box(3, 5, 18, 14, 3)}
        <circle cx="9" cy="10" r="1.5" />
        <path d="M3 17l5-4 4 3 3-2 6 4" />
      </>
    ),
  },
  curriculum: {
    fill: 'fill-logo-red',
    accent: <circle cx="8" cy="15" r="4" />,
    lines: (
      <>
        <circle cx="8" cy="15" r="4" />
        <path d="M11 12l9-9M17 6l2.5 2.5M14.5 8.5L16 10" />
      </>
    ),
  },
  deliveries: {
    fill: 'fill-logo-orange',
    accent: <path d="M3 8l9 5 9-5-9-5z" />,
    lines: (
      <>
        <path d="M3 8l9-5 9 5v8l-9 5-9-5z" />
        <path d="M3 8l9 5 9-5M12 13v8" />
      </>
    ),
  },
  assignments: {
    fill: 'fill-logo-cyan',
    accent: box(5, 4, 14, 17, 3),
    lines: (
      <>
        {box(5, 4, 14, 17, 3)}
        {box(9, 2.5, 6, 3.5, 1.5)}
        <path d="M9 11h6M9 15h4" />
      </>
    ),
  },
  subscriptions: {
    fill: 'fill-logo-magenta',
    accent: box(2.5, 9.5, 19, 4.5, 0),
    lines: (
      <>
        {box(2.5, 5, 19, 14, 3)}
        <path d="M2.5 9.5h19M2.5 14h19M6 17h3" />
      </>
    ),
  },
  audit: {
    fill: 'fill-logo-cyan',
    accent: <circle cx="12" cy="12" r="8.5" />,
    lines: (
      <>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 7v5l3.5 2" />
      </>
    ),
  },
  grades: {
    fill: 'fill-logo-yellow',
    accent: <circle cx="12" cy="9" r="6" />,
    lines: (
      <>
        <circle cx="12" cy="9" r="6" />
        <path d="M8.5 14l-1.5 7 5-3 5 3-1.5-7" />
      </>
    ),
  },
};

export function PortalIcon({
  name,
  tone,
  className,
}: {
  name: IconName;
  /** A `fill-*` class that takes the place of the icon's own colour, e.g. a course's. */
  tone?: string;
  className?: string;
}) {
  const { fill, accent, lines } = ICONS[name];

  return (
    <span aria-hidden="true" className={cn('grid size-8 shrink-0 place-items-center', className)}>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-5.5 stroke-neutral-900 transition-transform motion-safe:group-hover:-rotate-6 motion-safe:group-hover:scale-110"
      >
        <g className={cn('stroke-none', tone ?? fill)} transform="translate(1.8 1.8)">
          {accent}
        </g>
        {lines}
      </svg>
    </span>
  );
}
