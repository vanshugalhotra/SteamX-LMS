import { Check, Copy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ERROR_TOAST_DURATION_MS } from '@/lib/toast-error';
import { cn } from '@/lib/utils';

const COPIED_FEEDBACK_MS = 2000;

interface CopyButtonProps {
  value: string;
  /** What is being copied, e.g. "SteamX ID". Used in the accessible name and messages. */
  label: string;
  /** Show the word "Copy" next to the icon instead of an icon-only button. */
  showText?: boolean;
  className?: string;
}

/** Copies an ID or credential. The value is never logged or put in the toast. */
export function CopyButton({ value, label, showText = false, className }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => {
      setCopied(false);
    }, COPIED_FEEDBACK_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      toast.error(`Couldn't copy the ${label}. Select it and copy it by hand.`, {
        duration: ERROR_TOAST_DURATION_MS,
      });
    }
  };

  const Icon = copied ? Check : Copy;

  return (
    <button
      type="button"
      onClick={() => void copy()}
      aria-label={showText ? undefined : `Copy ${label}`}
      className={cn(
        'inline-flex h-9 pointer-coarse:min-h-11 pointer-coarse:min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-lg text-sm font-medium text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none',
        showText ? 'px-3' : 'w-9',
        copied && 'text-success-ink hover:text-success-ink',
        className,
      )}
    >
      <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
      {showText && (copied ? 'Copied' : 'Copy')}
      <span role="status" className="sr-only">
        {copied ? `${label} copied` : ''}
      </span>
    </button>
  );
}
