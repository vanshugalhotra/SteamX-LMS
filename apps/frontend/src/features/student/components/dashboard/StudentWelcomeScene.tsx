/**
 * The picture at the top of the dashboard: the robot waves from its planet, in front of the moon. Only the
 * dashboard has a night sky, so it feels like the start of the trip. Decorative.
 */
import { RobotShapes } from '../StudentRobot';

/** Four points, 16 wide, around 0,0. */
const SPARKLE = 'M0-8l2 6 6 2-6 2-2 6-2-6-6-2 6-2z';

/** x, y and radius. On the left they stay near the top, clear of the greeting. */
const STARS = [
  [-960, 30, 1.5],
  [-880, 16, 2],
  [-790, 36, 1.5],
  [-690, 20, 2],
  [-600, 34, 1.5],
  [-500, 16, 1.5],
  [-430, 32, 2],
  [-345, 18, 1.5],
  [-230, 36, 1.5],
  [-140, 18, 2],
  [-40, 48, 2],
  [30, 18, 1.5],
  [95, 96, 2],
  [160, 40, 2],
  [205, 118, 1.5],
  [330, 24, 2],
  [345, 128, 1.5],
  [548, 112, 2],
  [500, 18, 1.5],
  [586, 92, 1.5],
];

const rocket = (
  <>
    <path
      d="M112 158C140 104 186 84 232 80"
      strokeWidth="3"
      strokeLinecap="round"
      strokeDasharray="1 10"
      className="fill-none stroke-white"
    />
    {/* Points right and a little up */}
    <g transform="translate(272 72) rotate(76)">
      <path d="M-7 27h14l-7 20z" className="fill-yellow-500" />
      <path d="M-3.500 27h7l-3.500 10z" className="fill-white" />
      <path d="M-12 6l-11 14v11l12-7zM12 6l11 14v11l-12-7z" className="fill-coral-500" />
      <path
        d="M0-34c11 9 14 22 14 36 0 10-2 18-5 25H-9c-3-7-5-15-5-25 0-14 3-27 14-36z"
        className="fill-white"
      />
      <path
        d="M0-34c6 5 9.500 11 11.500 18h-23c2-7 5.500-13 11.500-18z"
        className="fill-coral-500"
      />
      <circle cy="-3" r="6.500" className="fill-secondary" />
      <circle cy="-3" r="4" className="fill-blue-300" />
    </g>
  </>
);

const greenhouse = (
  <g transform="translate(268 172)">
    <path d="M-30 0a30 30 0 0 1 60 0z" className="fill-blue-200" />
    <path d="M0 0v-15" strokeWidth="3" strokeLinecap="round" className="stroke-teal-700" />
    <path
      d="M0-11c-9 1-14-3-15-10 9-1 14 3 15 10zM0-14c0-7 4-11 12-11 0 7-4 11-12 11z"
      className="fill-green-500"
    />
    <path
      d="M-20-9a22 22 0 0 1 9-11"
      strokeWidth="3"
      strokeLinecap="round"
      className="fill-none stroke-white"
    />
    <rect x="-34" y="-3" width="68" height="9" rx="3" className="fill-white" />
  </g>
);

export function StudentWelcomeScene({ className }: { className?: string }) {
  return (
    // The picture stays on the right; the sky and the planet fill the width.
    <svg
      viewBox="-1000 0 1600 220"
      preserveAspectRatio="xMaxYMax slice"
      aria-hidden="true"
      className={className}
    >
      <g className="fill-white">
        {STARS.map(([x, y, r]) => (
          <circle key={x} cx={x} cy={y} r={r} />
        ))}
      </g>
      <g className="fill-yellow-300">
        <path d={SPARKLE} transform="translate(-285 30) scale(.8)" />
        <path d={SPARKLE} transform="translate(126 66) scale(.8)" />
        <path d={SPARKLE} transform="translate(352 62)" />
        <path d={SPARKLE} transform="translate(-740 24) scale(.8)" />
      </g>

      {/* Moon */}
      <circle cx="444" cy="106" r="88" className="fill-yellow-200" />
      <g className="fill-yellow-300">
        <circle cx="388" cy="80" r="12" />
        <circle cx="410" cy="44" r="7" />
        <circle cx="496" cy="68" r="9" />
        <circle cx="478" cy="38" r="5" />
        <circle cx="384" cy="124" r="7" />
      </g>

      {/* Planet with a ring */}
      <g transform="translate(562 44) rotate(-18)">
        <circle r="17" className="fill-purple-500" />
        <path d="M-16-5h32M-16.500 5h33" strokeWidth="3" className="stroke-purple-300" />
        <path
          d="M-16-4c-9 1-14 3-14 5 0 4 13 7 30 7s30-3 30-7c0-2-5-4-14-5"
          strokeWidth="4"
          strokeLinecap="round"
          className="fill-none stroke-coral-500"
        />
      </g>
      {rocket}

      {/* The robot's planet */}
      <ellipse cx="-420" cy="560" rx="900" ry="404" className="fill-teal-800" />
      <ellipse cx="150" cy="560" rx="1250" ry="394" className="fill-teal-500" />
      <g className="fill-teal-700">
        <ellipse cx="140" cy="194" rx="34" ry="7" />
        <ellipse cx="350" cy="202" rx="26" ry="6" />
        <ellipse cx="560" cy="204" rx="22" ry="5" />
        <ellipse cx="-180" cy="200" rx="40" ry="7" />
        <ellipse cx="-520" cy="212" rx="30" ry="5" />
      </g>
      {greenhouse}

      {/* Flag */}
      <path d="M534 190v-62" strokeWidth="4" strokeLinecap="round" className="stroke-white" />
      <path d="M536 128h36l-9 12 9 12h-36z" className="fill-coral-500" />

      <g transform="translate(400 86) scale(2)">
        {/* Behind the body, so it seems to grow out of its shoulder. */}
        <g className="origin-bottom-left animate-robot-wave [transform-box:fill-box] motion-reduce:animate-none">
          <path
            d="M40 27l10-12"
            strokeWidth="5"
            strokeLinecap="round"
            className="stroke-coral-500"
          />
          <circle cx="51" cy="13" r="5" className="fill-teal-500" />
        </g>
        <RobotShapes lit />
      </g>
    </svg>
  );
}
