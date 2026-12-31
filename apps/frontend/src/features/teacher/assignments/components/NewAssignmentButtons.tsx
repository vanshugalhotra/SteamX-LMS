/** Create and Use template for My Assignments, where the teacher first has to say for which class. */
import { useState } from 'react';
import { LayoutTemplate, Plus } from 'lucide-react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FormField } from '@/components/ui/form-field';
import { Select } from '@/components/ui/select';
import type { Delivery } from '@/features/deliveries/model/types';
import { PATHS } from '@/lib/paths';
import { useReturnState } from '@/lib/use-return-state';
import { cn } from '@/lib/utils';

const START_PATHS = {
  create: PATHS.teacher.deliveryAssignmentNew,
  template: PATHS.teacher.deliveryAssignmentTemplate,
};

export function NewAssignmentButtons({
  deliveries,
  onBanner = false,
}: {
  deliveries: Delivery[];
  /** In the coloured header of a list page, where every add button is a navy pill. */
  onBanner?: boolean;
}) {
  const navigate = useNavigate();
  const returnState = useReturnState();
  const [asking, setAsking] = useState<keyof typeof START_PATHS | null>(null);
  const [deliveryId, setDeliveryId] = useState('');

  const open = (start: keyof typeof START_PATHS, id: string) => {
    void navigate(START_PATHS[start](id), { state: returnState });
  };
  const begin = (start: keyof typeof START_PATHS) => {
    if (deliveries.length === 1) open(start, deliveries[0].id);
    else setAsking(start);
  };

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="secondary"
        size={onBanner ? 'default' : 'sm'}
        className={cn(onBanner && 'rounded-full border-white')}
        disabled={deliveries.length === 0}
        onClick={() => {
          begin('template');
        }}
      >
        <LayoutTemplate aria-hidden="true" />
        Use template
      </Button>
      <Button
        variant={onBanner ? 'brand' : 'default'}
        size={onBanner ? 'default' : 'sm'}
        className={cn(onBanner && 'rounded-full')}
        disabled={deliveries.length === 0}
        onClick={() => {
          begin('create');
        }}
      >
        <Plus aria-hidden="true" />
        Create assignment
      </Button>
      <ConfirmDialog
        open={asking !== null}
        title={asking === 'template' ? 'Use template' : 'Create assignment'}
        description="Choose the delivery this assignment is for."
        confirmLabel="Continue"
        confirmDisabled={deliveryId === ''}
        onConfirm={() => {
          if (asking) open(asking, deliveryId);
        }}
        onCancel={() => {
          setAsking(null);
        }}
      >
        <FormField label="Delivery">
          {(aria) => (
            <Select
              {...aria}
              className="w-full"
              value={deliveryId}
              onChange={(event) => {
                setDeliveryId(event.target.value);
              }}
            >
              <option value="">Select a delivery</option>
              {deliveries.map((delivery) => (
                <option key={delivery.id} value={delivery.id}>
                  {delivery.displayName}
                </option>
              ))}
            </Select>
          )}
        </FormField>
      </ConfirmDialog>
    </div>
  );
}
