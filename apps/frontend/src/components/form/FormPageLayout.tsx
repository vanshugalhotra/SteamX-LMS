import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface FormPageLayoutProps {
  title: string;
  subtitle: string;
  /** Where the breadcrumb's parent link goes. */
  backTo: string;
  backLabel: string;
  /** Shows a Back arrow before the breadcrumb. Admin pages only. */
  showBack?: boolean;
  tag?: string;
  tagVariant?: 'success' | 'warning' | 'neutral';
  /** Kept for callers that ask for a tighter header; the header is now always compact. */
  compactHeader?: boolean;
  className?: string;
  contentClassName?: string;
  children: ReactNode;
  /** Optional tab navigation shown between the header and the content card. */
  tabs?: ReactNode;
  /** Extra content below the form card (e.g. the school directory). */
  below?: ReactNode;
}

/** Form page template: breadcrumb, title, one-line description, then the form in one card. */
export function FormPageLayout({
  title,
  subtitle,
  backTo,
  backLabel,
  showBack = false,
  tag,
  tagVariant = 'success',
  className,
  contentClassName,
  children,
  tabs,
  below,
}: FormPageLayoutProps) {
  return (
    <div className={cn('max-w-4xl space-y-6', className)}>
      <header>
        <Breadcrumb
          items={[{ label: backLabel, to: backTo }, { label: title }]}
          backFallback={showBack ? backTo : undefined}
        />
        <h1 className="mt-3 flex flex-wrap items-center gap-3 text-xl font-semibold">
          {title}
          {tag && <Badge variant={tagVariant}>{tag}</Badge>}
        </h1>
        <p className="mt-1 max-w-[70ch] text-sm text-neutral-600">{subtitle}</p>
      </header>
      {tabs}
      <Card className={contentClassName}>{children}</Card>
      {below}
    </div>
  );
}
