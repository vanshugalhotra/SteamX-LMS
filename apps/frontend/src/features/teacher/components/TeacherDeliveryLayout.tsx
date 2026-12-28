/** Shared frame of a delivery's Lessons, Students and Assignments tabs. */
import type { ReactNode } from 'react';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { DeliveryBlockedNotice } from '@/features/deliveries/components/DeliveryBlockedNotice';
import { getDeliveryStatus } from '@/features/deliveries/model/status';
import type { Delivery } from '@/features/deliveries/model/types';
import { PATHS } from '@/lib/paths';
import { TeacherDeliveryTabs } from './TeacherDeliveryTabs';

export function TeacherDeliveryLayout({
  deliveryId,
  delivery,
  subtitle,
  tips,
  children,
}: {
  deliveryId: string;
  /** Undefined while it loads or when it failed to load. */
  delivery: Delivery | undefined;
  subtitle: string;
  tips: string[];
  children: ReactNode;
}) {
  const status = delivery && getDeliveryStatus(delivery);

  return (
    <FormPageLayout
      title={delivery?.displayName ?? 'Delivery'}
      tag={status?.label}
      tagVariant={status?.variant}
      subtitle={subtitle}
      tips={tips}
      backTo={PATHS.teacher.deliveries}
      backLabel="My deliveries"
      className="max-w-6xl"
      tabs={
        deliveryId && (
          <>
            <TeacherDeliveryTabs deliveryId={deliveryId} />
            {delivery && <DeliveryBlockedNotice delivery={delivery} />}
          </>
        )
      }
    >
      {children}
    </FormPageLayout>
  );
}
