/** The student portal's robot, and the line it follows on the assignments page. Decorative. */
import { useEffect, useState, type RefObject } from 'react';
import { Flag } from 'lucide-react';
import { cn } from '@/lib/utils';

/** The drawing itself, 44 by 48, for use inside an `svg`. */
export function RobotShapes({ lit = false }: { lit?: boolean }) {
  return (
    <>
      <path d="M22 13V7" strokeWidth="2.5" className="stroke-secondary" />
      <circle
        cx="22"
        cy="6"
        r="3.5"
        strokeWidth="1.5"
        className={cn('stroke-secondary', lit ? 'fill-yellow-500' : 'fill-white')}
      />
      <rect x="1" y="20" width="6" height="11" rx="3" className="fill-coral-500" />
      <rect x="37" y="20" width="6" height="11" rx="3" className="fill-coral-500" />
      <rect x="7" y="36" width="11" height="11" rx="3.5" className="fill-secondary" />
      <rect x="26" y="36" width="11" height="11" rx="3.5" className="fill-secondary" />
      <rect x="4" y="12" width="36" height="28" rx="8" className="fill-teal-500" />
      <rect x="9" y="18" width="26" height="14" rx="6" className="fill-secondary" />
      {/* The eyes look at the assignment the robot was called to. */}
      <g
        className={cn(
          'fill-yellow-200 transition-transform duration-300 motion-reduce:transition-none',
          lit && 'translate-x-[2.5px]',
        )}
      >
        <circle cx="17" cy="25" r="3" />
        <circle cx="27" cy="25" r="3" />
      </g>
    </>
  );
}

export function Robot({ lit = false, className }: { lit?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 44 48" aria-hidden="true" className={cn('h-auto w-9 sm:w-11', className)}>
      <RobotShapes lit={lit} />
    </svg>
  );
}

/**
 * The black tape down the left of a list and the robot on it. The robot parks at the element with
 * `data-stop={stopId}` inside `listRef`. The list must be `relative` and clip what overflows.
 */
export function RobotTrack({
  listRef,
  stopId,
  called,
}: {
  listRef: RefObject<HTMLElement | null>;
  stopId: string;
  /** The student points at this stop; otherwise the robot just waits there. */
  called: boolean;
}) {
  const [top, setTop] = useState<number | null>(null);

  useEffect(() => {
    const list = listRef.current;
    // Not in the test browser. The page works without the robot.
    if (!list || typeof ResizeObserver === 'undefined') return;
    // Runs once at the start, and again when text wraps differently.
    const observer = new ResizeObserver(() => {
      const stop = list.querySelector(`[data-stop="${CSS.escape(stopId)}"]`);
      if (stop) setTop(stop.getBoundingClientRect().top - list.getBoundingClientRect().top);
    });
    observer.observe(list);
    return () => {
      observer.disconnect();
    };
  }, [listRef, stopId]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 left-7 z-1 sm:left-11"
    >
      <span className="absolute top-0 bottom-8 w-1 -translate-x-1/2 bg-secondary" />
      {top !== null && (
        <span
          className="absolute top-0 left-0 transition-transform duration-500 ease-in-out motion-reduce:transition-none"
          style={{ transform: `translateY(${String(top)}px)` }}
        >
          <span className="block animate-robot-arrive motion-reduce:animate-none">
            <span className="block w-max -translate-x-1/2 -translate-y-1/2">
              {/* A new key restarts the rattle on every drive. */}
              <span key={stopId} className="block animate-robot-rattle motion-reduce:animate-none">
                <Robot lit={called} />
              </span>
            </span>
          </span>
        </span>
      )}
    </div>
  );
}

/** The end of the track, below the last assignment. */
export function RobotFinishLine() {
  return (
    <div
      aria-hidden="true"
      className="flex h-16 items-center gap-3 border-t border-border pl-4 text-sm text-neutral-600 sm:pl-8"
    >
      <span className="z-2 grid size-7 place-items-center rounded-lg bg-secondary text-secondary-foreground">
        <Flag className="size-4" strokeWidth={1.75} />
      </span>
      Finish line
    </div>
  );
}

/** Instead of an empty list: the robot drives up to the flag and spins once. */
export function RobotAllDone({ title }: { title: string }) {
  return (
    <div className="flex flex-col items-center overflow-hidden px-6 py-12 text-center">
      <div aria-hidden="true" className="relative flex h-14 w-64 items-end justify-center">
        <span className="absolute inset-x-0 bottom-0 h-1 bg-secondary" />
        <span className="mb-1 block origin-center animate-robot-finish motion-reduce:animate-none">
          <Robot lit />
        </span>
        <Flag className="absolute right-4 bottom-1 size-10 fill-accent text-secondary" />
      </div>
      <h3 className="mt-5 text-lg font-semibold">{title}</h3>
    </div>
  );
}
