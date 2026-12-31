import { X, type LucideIcon } from 'lucide-react';
import { useId, useRef, type ReactNode, type RefObject } from 'react';
import { cn } from '@/lib/utils';
import { useNativeDialog } from './use-native-dialog';

const WIDTHS = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-3xl', xl: 'max-w-5xl' } as const;

interface ModalProps {
  open: boolean;
  title: string;
  description?: ReactNode;
  /** Shown on a small tile before the title. */
  icon?: LucideIcon;
  /** Colours of that tile. */
  iconClass?: string;
  /** Turns the title into a coloured band across the top: its background and border colour. */
  bandClass?: string;
  /** Buttons, right-aligned. Put the main action last. */
  footer?: ReactNode;
  size?: keyof typeof WIDTHS;
  /** Hides the close button and ignores Escape, e.g. while a save is running. */
  locked?: boolean;
  /** Off when closing needs a decision first, so the content brings its own buttons. */
  closeButton?: boolean;
  /**
   * For a dialog that is mounted only while open: close it with `dialogRef.current?.close()`, so
   * the browser puts the focus back before `onClose` unmounts it.
   */
  dialogRef?: RefObject<HTMLDialogElement | null>;
  onClose: () => void;
  children?: ReactNode;
}

/** Native <dialog>: focus trapping, Escape and the top layer come from the browser. */
export function Modal({
  open,
  title,
  description,
  icon: Icon,
  iconClass = 'bg-primary-tint text-primary-dark',
  bandClass,
  footer,
  size = 'md',
  locked = false,
  closeButton = true,
  dialogRef,
  onClose,
  children,
}: ModalProps) {
  const ownRef = useRef<HTMLDialogElement>(null);
  const ref = dialogRef ?? ownRef;
  useNativeDialog(ref, open);
  const titleId = useId();
  const descriptionId = useId();
  const showClose = closeButton && !locked;

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onClose={(event) => {
        // React also reports the `close` of a dialog inside this one.
        if (event.target === event.currentTarget) onClose();
      }}
      onCancel={(event) => {
        if (locked && event.target === event.currentTarget) event.preventDefault();
      }}
      className={cn(
        'm-auto w-[calc(100%-2rem)] scrollbar-subtle rounded-lg border border-border bg-white p-5 text-foreground shadow-overlay backdrop:bg-neutral-900/50 motion-safe:open:animate-dialog-in sm:p-6',
        WIDTHS[size],
      )}
    >
      <div
        className={cn(
          'flex items-start gap-4',
          showClose && 'pr-9',
          bandClass &&
            cn(
              '-mx-5 -mt-5 border-b px-5 py-5 sm:-mx-6 sm:-mt-6 sm:px-6',
              showClose && 'pr-14 sm:pr-14',
              bandClass,
            ),
        )}
      >
        {Icon && (
          <span
            aria-hidden="true"
            className={cn('grid size-10 shrink-0 place-items-center rounded-lg', iconClass)}
          >
            <Icon className="size-5" strokeWidth={1.75} />
          </span>
        )}
        <div className={cn('min-w-0', Icon && !description && 'self-center')}>
          <h2 id={titleId} className="text-lg leading-snug font-semibold wrap-anywhere">
            {title}
          </h2>
          {description && (
            <p id={descriptionId} className="mt-1.5 text-sm text-neutral-600 wrap-anywhere">
              {description}
            </p>
          )}
        </div>
      </div>
      {children && <div className="mt-5">{children}</div>}
      {footer && (
        // Stays in view when a long dialog scrolls.
        <div className="sticky -bottom-5 z-10 -mx-5 mt-6 -mb-5 flex flex-wrap items-center justify-end gap-3 border-t border-border bg-white px-5 py-4 max-sm:*:flex-1 sm:-bottom-6 sm:-mx-6 sm:-mb-6 sm:px-6">
          {footer}
        </div>
      )}
      {/* Last, so the browser first focuses the first field or Cancel instead of this button. */}
      {showClose && (
        <button
          type="button"
          aria-label="Close"
          onClick={() => ref.current?.close()}
          className="absolute top-3 right-3 grid size-11 place-items-center rounded-lg text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
        >
          <X className="size-5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      )}
    </dialog>
  );
}
