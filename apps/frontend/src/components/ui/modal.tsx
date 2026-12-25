import { X } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { useNativeDialog } from './use-native-dialog';

const WIDTHS = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' } as const;

interface ModalProps {
  open: boolean;
  title: string;
  description?: string;
  /** Buttons, right-aligned. Put the main action last. */
  footer?: ReactNode;
  size?: keyof typeof WIDTHS;
  /** Hides the close button and ignores Escape, e.g. while a save is running. */
  locked?: boolean;
  onClose: () => void;
  children?: ReactNode;
}

/** Native <dialog>: focus trapping, Escape and the top layer come from the browser. */
export function Modal({
  open,
  title,
  description,
  footer,
  size = 'md',
  locked = false,
  onClose,
  children,
}: ModalProps) {
  const { dialogRef } = useNativeDialog(open);
  const titleId = useId();
  const descriptionId = useId();

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onClose={onClose}
      onCancel={(event) => {
        if (locked) event.preventDefault();
      }}
      className={cn(
        'm-auto w-[calc(100%-2rem)] rounded-lg border border-border bg-white p-6 text-foreground shadow-overlay backdrop:bg-neutral-900/40',
        WIDTHS[size],
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id={titleId} className="text-lg font-semibold">
            {title}
          </h2>
          {description && (
            <p id={descriptionId} className="mt-1 text-sm text-neutral-600">
              {description}
            </p>
          )}
        </div>
        {!locked && (
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="-mt-2.5 -mr-3 grid size-11 shrink-0 place-items-center rounded-lg text-neutral-600 outline-none hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-ring"
          >
            <X className="size-5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        )}
      </div>
      {children && <div className="mt-4">{children}</div>}
      {footer && <div className="mt-6 flex flex-wrap justify-end gap-3">{footer}</div>}
    </dialog>
  );
}
