/** Decoration: a teacher's desk. The bottom edge of the picture is the desk, so put it on a line. */
import { cn } from '@/lib/utils';

export function TeacherDeskArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 192 104" aria-hidden="true" className={cn('h-auto', className)}>
      {/* Plant */}
      <g className="fill-teal-500">
        <path d="M30 74C14 68 8 54 10 40c13 4 21 17 20 34z" />
        <path d="M30 74c16-6 22-18 20-32-13 4-21 15-20 32z" />
      </g>
      <path d="M30 76C21 60 21 42 30 26c9 16 9 34 0 50z" className="fill-teal-300" />
      <path d="M17 78h26l-4 26H21z" className="fill-coral-500" />
      <rect x="14" y="73" width="32" height="8" rx="2" className="fill-coral-300" />

      {/* Books with an apple on top */}
      <rect x="60" y="90" width="72" height="14" rx="3" className="fill-blue-500" />
      <rect x="70" y="90" width="6" height="14" className="fill-white" />
      <rect x="66" y="77" width="62" height="13" rx="3" className="fill-yellow-500" />
      <rect x="112" y="77" width="6" height="13" className="fill-white" />
      <rect x="62" y="65" width="58" height="12" rx="3" className="fill-magenta-500" />
      <rect x="72" y="65" width="6" height="12" className="fill-white" />
      <path
        d="M91 44c-4-3-14-3-14 8 0 7 5 13 10 13 2 0 3-1 4-1s2 1 4 1c5 0 10-6 10-13 0-11-10-11-14-8z"
        className="fill-red-500"
      />
      <path
        d="M91 45c0-4 1-7 3-9"
        className="fill-none stroke-neutral-800"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="M94 40c2-5 7-6 11-5-1 4-6 7-11 5z" className="fill-green-500" />

      {/* Pencil cup */}
      <g transform="rotate(-9 154 80)">
        <rect x="149" y="42" width="8" height="40" className="fill-yellow-500" />
        <path d="M149 42l4-10 4 10z" className="fill-yellow-200" />
        <path d="M151.4 36l1.6-4 1.6 4z" className="fill-neutral-800" />
      </g>
      <g transform="rotate(10 168 80)">
        <rect x="163" y="50" width="8" height="32" className="fill-blue-500" />
        <path d="M163 50l4-10 4 10z" className="fill-yellow-200" />
        <path d="M165.4 44l1.6-4 1.6 4z" className="fill-neutral-800" />
      </g>
      <path d="M144 72h34l-3 32h-28z" className="fill-purple-300" />
      <path d="M145 82h32l-.9 9h-30.3z" className="fill-purple-500" />
    </svg>
  );
}
