// Line icons from the lesson editor reference design, drawn on a 24px grid at 16px.
import { cn } from '@/lib/utils';

const PATHS = {
  grip: 'M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01',
  up: 'm6 15 6-6 6 6',
  down: 'm6 9 6 6 6-6',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  plus: 'M12 5v14M5 12h14',
  close: 'm6 6 12 12M18 6 6 18',
  text: 'M5 6V4h14v2M12 4v16M9 20h6',
  accordion: 'M4 5h16v5H4zM4 14h16M4 19h10',
  image: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M16 9h.01',
  video: 'M3 6h13v12H3zM16 10l5-3v10l-5-3',
  pdf: 'M6 3h8l5 5v13H6zM14 3v5h5M9 14h7M9 17h5',
  columns: 'M3 4h18v16H3zM12 4v16',
  check: 'm5 12 5 5 9-10',
  warning: 'M12 4 2.5 20h19zM12 10v4M12 17h.01',
  library: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  reload: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
  bold: 'M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z',
  italic: 'M10 5h8M6 19h8M14 5l-4 14',
  underline: 'M7 4v7a5 5 0 0 0 10 0V4M5 20h14',
  strike: 'M4 12h16M16 7c-1-3-8-3-8 1 0 5 8 3 8 8 0 4-7 4-9 1',
  highlight: 'm9 15 9-9-3-3-9 9v3zM4 21h16',
  bulletList: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  orderedList: 'M10 6h10M10 12h10M10 18h10M4 4h1v5M3 15h3l-3 5h3',
  checklist: 'm3 6 2 2 4-4M3 16l2 2 4-4M12 7h9M12 17h9',
  link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
  quote: 'M4 7h6v6c0 2-1 4-4 5M14 7h6v6c0 2-1 4-4 5',
  code: 'm8 7-5 5 5 5M16 7l5 5-5 5',
  table: 'M3 5h18v14H3zM3 10h18M9 10v9M15 10v9',
  divider: 'M3 12h18M8 5h8M8 19h8',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'm15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  superscript: 'm4 9 8 10M12 9 4 19M16 5c3-2 5 1 0 5h5',
  subscript: 'm4 5 8 10M12 5 4 15M16 15c3-2 5 1 0 5h5',
  clearFormat: 'M5 5h11M10.5 5 8 15M14 14l6 6M20 14l-6 6',
  alignLeft: 'M4 6h16M4 10h10M4 14h16M4 18h10',
  alignCenter: 'M4 6h16M7 10h10M4 14h16M7 18h10',
  alignRight: 'M4 6h16M10 10h10M4 14h16M10 18h10',
  alignJustify: 'M4 6h16M4 10h16M4 14h16M4 18h16',
  callout: 'M4 4h16v12H9l-5 4zM12 8h.01M12 11v2',
  duplicate: 'M8 8h12v12H8zM4 16V4h12',
  hint: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  contents: 'M4 6h16M4 12h10M4 18h13',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 11v5M12 7.6h.01',
  target:
    'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0zM13.2 12a1.2 1.2 0 1 1-2.4 0 1.2 1.2 0 0 1 2.4 0z',
  swipe: 'M4 12h16M8 8l-4 4 4 4M16 8l4 4-4 4',
} as const;

export type LessonIconName = keyof typeof PATHS;

// Dot-only glyphs need a heavier stroke to read at 16px.
const HEAVY: Partial<Record<LessonIconName, number>> = { grip: 3.4, more: 3.5 };

export function LessonIcon({ name, className }: { name: LessonIconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={cn('lx-i', className)}
      style={HEAVY[name] ? { strokeWidth: HEAVY[name] } : undefined}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
