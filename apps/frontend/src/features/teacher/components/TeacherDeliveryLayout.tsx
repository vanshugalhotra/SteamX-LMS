/** Shared frame of a delivery's tabs. */
import type { ReactNode } from 'react';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { PageTips } from '@/components/ui/page-tips';
import { Skeleton } from '@/components/ui/skeleton';
import { DeliveryBanner } from '@/features/deliveries/components/DeliveryBanner';
import { DeliveryBlockedNotice } from '@/features/deliveries/components/DeliveryBlockedNotice';
import { DeliveryTabs } from '@/features/deliveries/components/DeliveryTabs';
import type { Delivery } from '@/features/deliveries/model/types';
import { PATHS } from '@/lib/paths';

export function TeacherDeliveryLayout({
  deliveryId,
  delivery,
  isPending,
  subtitle,
  tips,
  children,
}: {
  deliveryId: string;
  /** Undefined while it loads or when it failed to load. */
  delivery: Delivery | undefined;
  /** The delivery is still loading. */
  isPending: boolean;
  subtitle: string;
  tips: string[];
  children: ReactNode;
}) {
  return (
    <div className="max-w-7xl space-y-6">
      <Breadcrumb
        items={[
          { label: 'My deliveries', to: PATHS.teacher.deliveries },
          { label: delivery?.label ?? 'Delivery' },
        ]}
      />
      {delivery ? (
        <DeliveryBanner delivery={delivery} />
      ) : (
        isPending && <Skeleton className="h-44" />
      )}
      {/* A delivery that failed to load has no other tabs to offer. */}
      {(delivery ?? isPending) && (
        <DeliveryTabs
          tabs={[
            { label: 'Lessons', to: PATHS.teacher.delivery(deliveryId) },
            { label: 'Students', to: PATHS.teacher.deliveryStudents(deliveryId) },
            { label: 'Assignments', to: PATHS.teacher.deliveryAssignments(deliveryId) },
            { label: 'Grades', to: PATHS.teacher.deliveryGrades(deliveryId) },
          ]}
        />
      )}
      {delivery && (
        <>
          <DeliveryBlockedNotice delivery={delivery} />
          <div className="flex items-center gap-1">
            <p className="max-w-[70ch] text-sm text-neutral-600">{subtitle}</p>
            <PageTips tips={tips} />
          </div>
        </>
      )}
      {children}
    </div>
  );
}
