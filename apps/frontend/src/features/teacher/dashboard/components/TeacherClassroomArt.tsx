/**
 * The banner's picture: a lesson board, a globe, a graduation cap and a paper plane. Fits any
 * subject. The bottom edge is the floor, so put it on the bottom of the banner. Decorative.
 */
const STAR = 'M0-8l2.4 4.9 5.4.8-3.9 3.8.9 5.4L0 4.3-4.8 6.9l.9-5.4-3.9-3.8 5.4-.8z';

export function TeacherClassroomArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 360 160" aria-hidden="true" className={className}>
      {/* A soft circle behind everything */}
      <circle cx="190" cy="104" r="88" className="fill-white/40" />

      {/* Paper plane and its path */}
      <path
        d="M14 98C10 60 40 72 44 52s20-26 38-22"
        className="fill-none stroke-neutral-500"
        strokeWidth="2"
        strokeDasharray="1 7"
        strokeLinecap="round"
      />
      <path d="M80 24l36-10-16 34-6-14z" className="fill-white" />
      <path d="M94 34l22-20-27 13z" className="fill-blue-300" />

      {/* The board on its stand */}
      <g className="stroke-yellow-800" strokeWidth="5" strokeLinecap="round">
        <path d="M148 118l-14 40M228 118l14 40M188 118v30" />
      </g>
      <rect x="124" y="26" width="128" height="96" rx="8" className="fill-yellow-600" />
      <rect x="131" y="33" width="114" height="82" rx="4" className="fill-white" />
      <rect x="141" y="43" width="46" height="6" rx="3" className="fill-neutral-800" />
      <rect x="141" y="55" width="30" height="5" rx="2.500" className="fill-neutral-300" />
      <rect x="141" y="84" width="13" height="23" rx="2" className="fill-coral-500" />
      <rect x="159" y="73" width="13" height="34" rx="2" className="fill-yellow-500" />
      <rect x="177" y="64" width="13" height="43" rx="2" className="fill-teal-500" />
      <circle cx="218" cy="72" r="18" className="fill-purple-200" />
      <path d="M218 72V54a18 18 0 0 1 16 26z" className="fill-purple-500" />
      <path d={STAR} transform="translate(232 101)" className="fill-yellow-500" />

      {/* Books with a graduation cap */}
      <rect x="52" y="142" width="64" height="16" rx="3" className="fill-magenta-500" />
      <rect x="60" y="142" width="6" height="16" className="fill-white" />
      <rect x="58" y="127" width="56" height="15" rx="3" className="fill-blue-500" />
      <rect x="100" y="127" width="6" height="15" className="fill-white" />
      <path d="M68 111v12q18 9 36 0v-12z" className="fill-neutral-800" />
      <path d="M86 92l36 15-36 15-36-15z" className="fill-neutral-900" />
      <path d="M86 107l28 7v13" className="fill-none stroke-yellow-500" strokeWidth="2.500" />
      <circle cx="114" cy="129" r="4" className="fill-yellow-500" />

      {/* Globe */}
      <path
        d="M300 62a36 36 0 0 1 0 72"
        className="fill-none stroke-neutral-800"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <circle cx="300" cy="98" r="29" className="fill-blue-500" />
      <g className="fill-green-500">
        <path d="M282 80q12-10 22-4 2 8-8 10t-6 12q-10 2-14-6 1-7 6-12z" />
        <path d="M308 100q12-4 18 2-3 16-15 21-2-9-7-13t4-10z" />
      </g>
      <rect x="297" y="134" width="6" height="16" className="fill-neutral-800" />
      <rect x="278" y="148" width="44" height="10" rx="5" className="fill-coral-500" />

      {/* An idea */}
      <circle cx="284" cy="30" r="15" className="fill-yellow-300" />
      <rect x="278" y="43" width="12" height="9" rx="2" className="fill-neutral-800" />
      <path
        d="M279 31l5 6 5-6M284 7V2M262 30h-5M311 30h-5M268 14l-4-4M300 14l4-4"
        className="fill-none stroke-yellow-800"
        strokeWidth="2.500"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Confetti */}
      <path d={STAR} transform="translate(340 60) scale(0.800)" className="fill-yellow-500" />
      <circle cx="30" cy="128" r="5" className="fill-coral-500" />
      <circle cx="262" cy="62" r="4" className="fill-magenta-500" />
      <circle cx="342" cy="118" r="4" className="fill-teal-500" />
    </svg>
  );
}
