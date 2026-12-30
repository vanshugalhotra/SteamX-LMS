import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { Modal } from '@/components/ui/modal';
import type { Delivery } from '../model/types';
import { DeliveryForm } from './DeliveryForm';

export function DeliveryFormDialog({
  delivery,
  onClose,
}: {
  delivery: Delivery;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);

  return (
    <Modal
      open
      size="sm"
      icon={Pencil}
      title="Rename delivery"
      description="Change the name shown for this delivery."
      locked={busy}
      onClose={onClose}
    >
      <DeliveryForm
        mode="rename"
        delivery={delivery}
        onDone={onClose}
        onCancel={onClose}
        onBusyChange={setBusy}
      />
    </Modal>
  );
}
