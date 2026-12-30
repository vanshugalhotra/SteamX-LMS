import type { ReactNode } from 'react';
import { CircleHelp, TriangleAlert } from 'lucide-react';
import { Button } from './button';
import { Modal } from './modal';

interface ConfirmDialogProps {
  open: boolean;
  /** Name the thing being affected, e.g. "Remove Aarav Sharma from Robotics 7A?". */
  title: string;
  /** Say what will happen. */
  description: string;
  confirmLabel: string;
  confirmDisabled?: boolean;
  cancelLabel?: string;
  /** danger: delete, deactivate, revoke, remove. */
  tone?: 'default' | 'danger';
  /** A second way to go ahead, e.g. "Save and leave". Shown before the main button. */
  extraAction?: ReactNode;
  children?: ReactNode;
  pending?: boolean;
  pendingLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  confirmDisabled,
  cancelLabel = 'Cancel',
  tone = 'default',
  extraAction,
  children,
  pending = false,
  pendingLabel = 'Working…',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      title={title}
      description={description}
      size="sm"
      icon={tone === 'danger' ? TriangleAlert : CircleHelp}
      iconClass={tone === 'danger' ? 'bg-danger-tint text-danger-ink' : undefined}
      locked={pending}
      onClose={onCancel}
      footer={
        <>
          <Button type="button" variant="secondary" disabled={pending} onClick={onCancel}>
            {cancelLabel}
          </Button>
          {extraAction}
          <Button
            type="button"
            variant={tone === 'danger' ? 'danger' : 'default'}
            loading={pending}
            disabled={confirmDisabled === true}
            onClick={onConfirm}
          >
            {pending ? pendingLabel : confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Modal>
  );
}
