/**
 * Decoration: the robot of the assignments page next to its rocket, in front of a sun. The bottom edge
 * of the picture is the ground, so put it on a line. The rocket lifts off a little on hover.
 */
import { cn } from '@/lib/utils';
import { RobotShapes } from './StudentRobot';

export function StudentLaunchArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 208 136" aria-hidden="true" className={cn('group h-auto', className)}>
      {/* Sun */}
      <path d="M12 136a92 92 0 0 1 184 0z" className="fill-yellow-200" />

      {/* Planet */}
      <circle cx="34" cy="26" r="11" className="fill-magenta-300" />
      <ellipse
        cx="34"
        cy="26"
        rx="19"
        ry="5"
        transform="rotate(-18 34 26)"
        strokeWidth="2.5"
        className="fill-none stroke-purple-500"
      />

      {/* Books, with the robot on top */}
      <rect x="32" y="122" width="78" height="14" rx="3" className="fill-magenta-500" />
      <rect x="42" y="122" width="6" height="14" className="fill-white" />
      <rect x="38" y="109" width="66" height="13" rx="3" className="fill-blue-500" />
      <rect x="90" y="109" width="6" height="13" className="fill-white" />
      <g transform="translate(42.4 47.9) scale(1.3)">
        <RobotShapes lit />
      </g>

      {/* Rocket */}
      <g className="transition-transform duration-500 ease-out motion-safe:group-hover:-translate-y-3">
        <path
          d="M142 120h20l-10 16z"
          className="fill-coral-500 opacity-0 transition-opacity motion-safe:group-hover:opacity-100"
        />
        <path d="M133 88l-14 18v24l16-12z" className="fill-coral-500" />
        <path d="M171 88l14 18v24l-16-12z" className="fill-coral-500" />
        <rect x="141" y="114" width="22" height="9" rx="2" className="fill-secondary" />
        <path
          d="M152 20c18 15 26 38 22 72l-5 24h-34l-5-24c-4-34 4-57 22-72z"
          className="fill-purple-500"
        />
        <path
          d="M152 20c9 7.5 15.5 17 19 28h-38c3.5-11 10-20.5 19-28z"
          className="fill-coral-500"
        />
        <circle cx="152" cy="69" r="11" className="fill-white" />
        <circle cx="152" cy="69" r="7" className="fill-secondary" />
        <path d="M133 100h38l-1.7 8h-34.6z" className="fill-purple-300" />
      </g>
    </svg>
  );
}
