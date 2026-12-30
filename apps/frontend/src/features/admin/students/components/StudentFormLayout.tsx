import type { ReactNode } from 'react';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { PATHS } from '@/lib/paths';

export function StudentFormLayout({
  title,
  subtitle,
  tag,
  tagVariant,
  children,
}: {
  title: string;
  subtitle: string;
  tag?: string;
  tagVariant?: 'success' | 'warning';
  children: ReactNode;
}) {
  return (
    <FormPageLayout
      title={title}
      subtitle={subtitle}
      tag={tag}
      tagVariant={tagVariant}
      bare
      backTo={PATHS.admin.students}
      backLabel="Students"
    >
      {children}
    </FormPageLayout>
  );
}
