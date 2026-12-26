import type { ReactNode } from 'react';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { FormAccentBar } from '@/components/form/FormAccentBar';
import { PATHS } from '@/lib/paths';
import { ClassSectionDirectory } from './ClassSectionDirectory';

export function ClassSectionFormLayout(props: {
  title: string;
  subtitle: string;
  tag?: string;
  tagVariant?: 'success' | 'warning';
  children: ReactNode;
}) {
  return (
    <FormPageLayout
      showBack
      {...props}
      className="max-w-7xl space-y-3"
      contentClassName="border-0 bg-transparent p-0"
      backTo={PATHS.admin.classSections}
      backLabel="Class sections"
    />
  );
}

export function ClassSectionFormGrid({
  children,
  preview,
  currentId,
  showDirectory = true,
}: {
  children: ReactNode;
  preview?: ReactNode;
  currentId?: string;
  /** Off while creating: the preview takes the side column instead. */
  showDirectory?: boolean;
}) {
  return (
    <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,2.1fr)_minmax(20rem,0.9fr)]">
      <div className="min-w-0 space-y-5">
        <div className="relative min-w-0 rounded-2xl border border-gray-200 bg-white p-5 lg:p-6">
          <FormAccentBar />
          {children}
        </div>
        {showDirectory && preview}
      </div>
      <div className="min-w-0 xl:sticky xl:top-23 xl:max-h-[calc(100dvh-6.75rem)] xl:self-start xl:overflow-y-auto">
        {showDirectory ? <ClassSectionDirectory currentId={currentId} /> : preview}
      </div>
    </div>
  );
}
