import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Toaster as Sonner } from 'sonner';

// Sonner reads these variables; pointing them at our tokens keeps toasts on the theme.
const THEME_VARS = {
  '--normal-bg': 'var(--color-white)',
  '--normal-border': 'var(--color-border)',
  '--normal-text': 'var(--color-foreground)',
  '--border-radius': 'var(--radius-lg)',
} as CSSProperties;

const iconClass = 'size-5';

/** App-wide toast outlet. Call toast.success / toast.error / toast.info / toast.warning. */
export function Toaster() {
  return (
    <Sonner
      position="top-center"
      closeButton
      style={THEME_VARS}
      toastOptions={{
        style: { fontFamily: 'var(--font-sans)', boxShadow: 'var(--shadow-overlay)' },
      }}
      icons={{
        success: <CircleCheck className={`${iconClass} text-success`} strokeWidth={1.75} />,
        error: <CircleAlert className={`${iconClass} text-danger`} strokeWidth={1.75} />,
        warning: <TriangleAlert className={`${iconClass} text-warning`} strokeWidth={1.75} />,
        info: <Info className={`${iconClass} text-info`} strokeWidth={1.75} />,
      }}
    />
  );
}
