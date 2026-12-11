import type { ReactNode } from 'react';
import { ArrowLeft, Eye, PencilLine } from 'lucide-react';
import { Link } from 'react-router';
import { BrandBackdrop } from '@/features/admin/components/BrandBackdrop';
import { Button } from '@/components/ui/button';
import { PATHS } from '@/lib/paths';

export function AssignmentTemplateEditorShell({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-300 space-y-5 pb-24">
      <BrandBackdrop className="rounded-3xl p-6 text-brand-navy sm:p-8">
        <div className="relative max-w-2xl">
          <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
          <p className="mt-1.5 text-sm leading-relaxed">
            Build a reusable assignment blueprint. When it&apos;s active, Teachers can copy it into
            their own courses.
          </p>
          <Button
            render={<Link to={PATHS.admin.assignmentTemplates} />}
            variant="brand"
            className="mt-6 rounded-full"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            All templates
          </Button>
        </div>
      </BrandBackdrop>
      <div
        role="tablist"
        aria-label="Template editor views"
        className="inline-flex gap-1 rounded-full border border-gray-200 bg-brand-tint p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected="true"
          className="inline-flex min-h-10 items-center gap-2 rounded-full bg-brand-navy px-5 text-sm font-semibold text-white"
        >
          <PencilLine className="size-4" aria-hidden="true" />
          Build
        </button>
        <button
          type="button"
          role="tab"
          aria-selected="false"
          disabled
          className="inline-flex min-h-10 cursor-not-allowed items-center gap-2 rounded-full px-5 text-sm font-semibold text-gray-500"
        >
          <Eye className="size-4" aria-hidden="true" />
          Student preview
        </button>
      </div>
      {children}
    </div>
  );
}
