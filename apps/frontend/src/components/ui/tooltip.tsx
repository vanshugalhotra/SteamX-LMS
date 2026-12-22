import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';
import type { ReactElement } from 'react';

interface TooltipProps {
  content: string;
  /** One focusable element (button, link). It becomes the trigger. */
  children: ReactElement<Record<string, unknown>>;
}

/** Extra detail on hover and keyboard focus. Never put the only copy of important text here. */
export function Tooltip({ content, children }: TooltipProps) {
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger render={children} />
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Positioner sideOffset={6} className="z-50">
          <TooltipPrimitive.Popup className="max-w-xs rounded-lg bg-neutral-900 px-3 py-1.5 text-xs text-white shadow-overlay">
            {content}
          </TooltipPrimitive.Popup>
        </TooltipPrimitive.Positioner>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}
