/** Decoration of the grading banner: a report card, a medal and ticks. Fits any subject. */
const STAR =
  'M0-16l4.700 9.500 10.500 1.500-7.600 7.400 1.800 10.500L0 8l-9.400 4.900 1.800-10.500-7.600-7.400 10.500-1.500z';

export function GradingArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 336 118" aria-hidden="true" className={className}>
      {/* Confetti */}
      <circle cx="22" cy="78" r="5" className="fill-coral-500" />
      <circle cx="116" cy="16" r="4" className="fill-magenta-500" />
      <circle cx="322" cy="22" r="5" className="fill-teal-500" />
      <rect
        x="40"
        y="26"
        width="9"
        height="9"
        rx="2"
        transform="rotate(20 44 30)"
        className="fill-blue-500"
      />
      <rect
        x="230"
        y="12"
        width="8"
        height="8"
        rx="2"
        transform="rotate(30 234 16)"
        className="fill-coral-500"
      />
      <path d={STAR} transform="translate(82 22) scale(0.500)" className="fill-yellow-500" />
      <path d={STAR} transform="translate(318 74) scale(0.600)" className="fill-yellow-500" />

      {/* A right answer */}
      <g transform="rotate(-10 78 74)">
        <rect x="52" y="48" width="52" height="52" rx="14" className="fill-purple-500" />
        <path
          d="M66 75l9 9 16-19"
          className="fill-none stroke-white"
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* The report card */}
      <rect
        x="132"
        y="20"
        width="84"
        height="88"
        rx="8"
        transform="rotate(-7 174 75)"
        className="fill-blue-300"
      />
      <g transform="rotate(5 176 70)">
        <rect x="132" y="12" width="88" height="98" rx="8" className="fill-white" />
        <path d="M140 12h72a8 8 0 0 1 8 8v10h-88V20a8 8 0 0 1 8-8z" className="fill-blue-500" />
        <rect x="142" y="18" width="34" height="6" rx="3" className="fill-white" />
        <text x="142" y="70" className="fill-coral-500 font-heading text-2xl font-semibold">
          A+
        </text>
        <g className="fill-neutral-200">
          <rect x="190" y="46" width="20" height="5" rx="2.500" />
          <rect x="190" y="56" width="20" height="5" rx="2.500" />
          <rect x="190" y="66" width="12" height="5" rx="2.500" />
        </g>
        <g className="fill-yellow-500">
          <path d={STAR} transform="translate(151 90) scale(0.500)" />
          <path d={STAR} transform="translate(171 90) scale(0.500)" />
          <path d={STAR} transform="translate(191 90) scale(0.500)" />
        </g>
      </g>

      {/* The medal */}
      <path d="M250 66l-10 40 15-7 9 13 9-44z" className="fill-magenta-500" />
      <path d="M290 66l10 40-15-7-9 13-9-44z" className="fill-magenta-300" />
      <circle cx="270" cy="50" r="31" className="fill-yellow-500" />
      <circle cx="270" cy="50" r="23" className="fill-yellow-300" />
      <path d={STAR} transform="translate(270 51)" className="fill-white" />
    </svg>
  );
}
