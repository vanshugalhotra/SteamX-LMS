import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { Card } from '@/components/ui/card';
import { PageTips } from '@/components/ui/page-tips';
import { cn } from '@/lib/utils';

interface FormPageLayoutProps {
  title: string;
  subtitle: string;
  /** Where the breadcrumb's parent link goes. */
  backTo: string;
  /** Router state for that link. */
  backState?: unknown;
  backLabel: string;
  tag?: string;
  tagVariant?: 'success' | 'warning' | 'neutral';
  className?: string;
  /** The content brings its own cards, e.g. a form beside its live preview. */
  bare?: boolean;
  /** Things to know about this page, behind an "i" button. */
  tips?: string[];
  children: ReactNode;
  /** Optional tab navigation shown between the header and the content card. */
  tabs?: ReactNode;
}

/** Form page template: breadcrumb, title, one-line description, then the form. */
export function FormPageLayout({
  title,
  subtitle,
  backTo,
  backState,
  backLabel,
  tag,
  tagVariant = 'success',
  className,
  bare = false,
  tips,
  children,
  tabs,
}: FormPageLayoutProps) {
  return (
    <div className={cn('space-y-6', bare ? 'max-w-7xl' : 'max-w-4xl', className)}>
      <header>
        <Breadcrumb
          items={[{ label: backLabel, to: backTo, state: backState }, { label: title }]}
        />
        <div className="mt-3 flex items-center gap-1">
          <h1 className="flex flex-wrap items-center gap-3 text-xl font-semibold">
            {title}
            {tag && (
              <Badge variant={tagVariant} className="max-w-full wrap-anywhere whitespace-normal">
                {tag}
              </Badge>
            )}
          </h1>
          {tips && <PageTips tips={tips} />}
        </div>
        <p className="mt-1 max-w-[70ch] text-sm text-neutral-600">{subtitle}</p>
      </header>
      {tabs}
      {bare ? children : <Card>{children}</Card>}
    </div>
  );
}
