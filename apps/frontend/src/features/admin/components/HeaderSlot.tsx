import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useOutletContext } from 'react-router';
import type { AdminOutletContext } from './AdminLayout';

/** Renders page-specific controls in the admin header between the calendar and profile. */
export function HeaderSlot({ children }: { children: ReactNode }) {
  const { headerSlot, setHeaderSlotActive } = useOutletContext<AdminOutletContext>();
  useEffect(() => {
    setHeaderSlotActive(true);
    return () => {
      setHeaderSlotActive(false);
    };
  }, [setHeaderSlotActive]);
  return headerSlot ? createPortal(children, headerSlot) : null;
}
