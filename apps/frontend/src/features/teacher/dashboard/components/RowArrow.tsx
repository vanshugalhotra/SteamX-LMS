import { ChevronRight } from 'lucide-react';

/** At the end of a row that is a link. Moves a little on hover. */
export function RowArrow() {
  return (
    <ChevronRight
      className="size-4 shrink-0 text-neutral-500 transition-transform motion-safe:group-hover:translate-x-0.5 motion-reduce:transition-none"
      strokeWidth={1.75}
      aria-hidden="true"
    />
  );
}
