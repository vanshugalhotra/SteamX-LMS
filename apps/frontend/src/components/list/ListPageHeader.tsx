import type { ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { ButtonLink } from '@/components/ui/button-link';
import { PageTips } from '@/components/ui/page-tips';

interface ListPageHeaderProps {
  title: string;
  description: string;
  /** The add button. Leave it out where records cannot be added from the page. */
  add?: {
    label: string;
    to: string;
    /** Link state, e.g. from `useReturnState` so the form can link back to this exact list. */
    state?: unknown;
  };
  /** Things to know about this page, behind an "i" button. */
  tips?: string[];
  /** Shown under the description, e.g. the steps of a task. */
  children?: ReactNode;
}

/** Banner at the top of a list page: what the list is and, usually, the button that adds to it. */
export function ListPageHeader({ title, description, add, tips, children }: ListPageHeaderProps) {
  return (
    <section className="relative flex min-h-52 flex-col justify-between overflow-hidden rounded-3xl bg-teal-500 p-6 text-brand-navy sm:p-8">
      <div
        aria-hidden="true"
        className="absolute -right-10 -top-12 size-48 rounded-full bg-coral-500 sm:size-56"
      />
      <div
        aria-hidden="true"
        className="absolute right-24 top-14 hidden size-24 rounded-full bg-yellow-500 sm:block"
      />
      <div className="relative max-w-2xl">
        <div className="flex items-center gap-1">
          <h1 className="text-2xl font-semibold sm:text-3xl">{title}</h1>
          {tips && <PageTips tips={tips} />}
        </div>
        <p className="mt-1 text-sm">{description}</p>
      </div>
      {children && <div className="relative mt-6">{children}</div>}
      {add && (
        <div className="relative mt-5 flex flex-wrap items-end gap-4">
          <ButtonLink
            to={add.to}
            state={add.state}
            className="rounded-full bg-brand-navy text-white hover:bg-brand-navy/90"
          >
            <Plus className="size-4" aria-hidden="true" />
            {add.label}
          </ButtonLink>
        </div>
      )}
    </section>
  );
}
