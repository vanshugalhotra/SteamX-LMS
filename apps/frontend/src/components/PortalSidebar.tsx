/**
 * The frame of the admin, teacher and student sidebars: a drawer on phones, and a column that can
 * shrink to icons on desktop. Each portal puts its own links inside.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { ChevronLeft, X } from 'lucide-react';
import { keepFocusInside } from '@/lib/use-portal-drawer';
import { cn } from '@/lib/utils';

interface PortalSidebarProps {
  /** The menu button points to this with `aria-controls`. */
  id: string;
  label: string;
  isOpen: boolean;
  onClose: () => void;
  compact: boolean;
  onCompactChange: (compact: boolean) => void;
  className?: string;
  children: ReactNode;
}

export function PortalSidebar({
  id,
  label,
  isOpen,
  onClose,
  compact,
  onCompactChange,
  className,
  children,
}: PortalSidebarProps) {
  const toggleLabel = compact ? 'Expand sidebar' : 'Collapse sidebar';

  return (
    <>
      {isOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={onClose}
          tabIndex={-1}
          className="fixed inset-0 z-20 bg-black/45 lg:hidden"
        />
      )}
      <aside
        onKeyDown={isOpen ? keepFocusInside : undefined}
        id={id}
        role={isOpen ? 'dialog' : undefined}
        aria-modal={isOpen ? true : undefined}
        aria-label={label}
        className={cn(
          'fixed inset-y-0 left-0 z-30 flex w-72 flex-col border-r border-border bg-white transition-[transform,visibility,width] duration-200 motion-reduce:transition-none lg:visible lg:sticky lg:top-0 lg:h-svh lg:w-64 lg:shrink-0 lg:translate-x-0',
          isOpen ? 'visible translate-x-0' : 'invisible -translate-x-full',
          compact && 'lg:w-21',
          className,
        )}
      >
        {children}
        <button
          type="button"
          aria-label={toggleLabel}
          aria-expanded={!compact}
          aria-controls={id}
          title={toggleLabel}
          onClick={() => {
            onCompactChange(!compact);
          }}
          className="absolute top-9 -right-3.5 z-50 hidden size-7 place-items-center rounded-full border border-border bg-white text-neutral-900 shadow-md outline-none transition-colors hover:border-coral-500 hover:text-coral-700 focus-visible:ring-4 focus-visible:ring-ring/40 lg:grid"
        >
          <ChevronLeft
            className={cn('size-3.5 transition-transform', compact && 'rotate-180')}
            aria-hidden="true"
          />
        </button>
      </aside>
    </>
  );
}

/** Closes the drawer. It takes the focus when the drawer opens. */
export function SidebarCloseButton({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (isOpen) ref.current?.focus();
  }, [isOpen]);

  return (
    <button
      ref={ref}
      type="button"
      aria-label="Close menu"
      onClick={onClose}
      className="grid size-11 shrink-0 place-items-center rounded-lg text-neutral-900 outline-none hover:bg-neutral-200 focus-visible:ring-4 focus-visible:ring-ring/40 lg:hidden"
    >
      <X className="size-5" aria-hidden="true" />
    </button>
  );
}

/** How much work waits behind a link. Shows nothing at zero. */
export function SidebarCount({
  count,
  label,
  compact,
}: {
  count: number;
  /** Read after the number, e.g. "to grade". */
  label: string;
  compact: boolean;
}) {
  if (count === 0) return null;
  return (
    <span
      className={cn(
        'ml-auto min-w-6 rounded-full bg-primary px-1.5 text-center text-xs leading-5 font-semibold text-white',
        compact && 'lg:absolute lg:top-1 lg:right-1 lg:ml-0 lg:min-w-5 lg:px-1',
      )}
    >
      {count > 99 ? '99+' : count}
      <span className="sr-only"> {label}</span>
    </span>
  );
}
