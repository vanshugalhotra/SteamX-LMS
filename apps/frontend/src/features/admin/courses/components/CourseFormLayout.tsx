import type { ReactNode } from 'react';
import { BackLink } from '@/components/ui/back-link';
import { PATHS } from '@/lib/paths';

interface CourseFormLayoutProps {
  title: string;
  subtitle: string;
  /** Optional button beside the title. */
  action?: ReactNode;
  children: ReactNode;
}

export function CourseFormLayout({ title, subtitle, action, children }: CourseFormLayoutProps) {
  return (
    <div className="space-y-5">
      <BackLink to={PATHS.admin.courses}>All courses</BackLink>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{title}</h1>
          <p className="mt-1 text-sm text-gray-600">{subtitle}</p>
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}
