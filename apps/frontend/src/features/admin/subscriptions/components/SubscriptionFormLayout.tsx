import type { ReactNode } from 'react';
import { FormPageLayout } from '@/components/form/FormPageLayout';

interface SubscriptionFormLayoutProps {
  title: string;
  subtitle: string;
  /** The list view the admin came from. */
  backTo: string;
  children: ReactNode;
}

export function SubscriptionFormLayout({
  title,
  subtitle,
  backTo,
  children,
}: SubscriptionFormLayoutProps) {
  return (
    <FormPageLayout
      showBack
      title={title}
      subtitle={subtitle}
      backTo={backTo}
      backLabel="Subscriptions"
    >
      {children}
    </FormPageLayout>
  );
}
