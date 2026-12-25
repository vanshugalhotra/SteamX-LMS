import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';

interface ConfirmDialogMockProps {
  open: boolean;
  title?: string;
  description?: string;
  confirmLabel: string;
  onConfirm: () => void;
  children?: ReactNode;
}

export function ConfirmDialogMock({
  open,
  title,
  description,
  confirmLabel,
  onConfirm,
  children,
}: ConfirmDialogMockProps) {
  if (!open) return null;

  return (
    <>
      {title && <p>{title}</p>}
      {description && <p>{description}</p>}
      <Button type="button" onClick={onConfirm}>
        Confirm {confirmLabel}
      </Button>
      {children}
    </>
  );
}
