import { Plus } from 'lucide-react';
import { ButtonLink } from '@/components/ui/button-link';
import { PageTips } from '@/components/ui/page-tips';

interface ListPageHeaderProps {
  title: string;
  description: string;
  addLabel: string;
  addTo: string;
  /** Things to know about this page, behind an "i" button. */
  tips?: string[];
}

/** Banner at the top of a list page: what the list is and the button that adds to it. */
export function ListPageHeader({ title, description, addLabel, addTo, tips }: ListPageHeaderProps) {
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
      <div className="relative mt-5 flex flex-wrap items-end gap-4">
        <ButtonLink
          to={addTo}
          className="rounded-full bg-brand-navy text-white hover:bg-brand-navy/90"
        >
          <Plus className="size-4" aria-hidden="true" />
          {addLabel}
        </ButtonLink>
      </div>
    </section>
  );
}
