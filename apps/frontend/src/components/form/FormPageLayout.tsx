import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface FormPageLayoutProps {
  title: string;
  subtitle: string;
  /** Where "Back" and the breadcrumb go. */
  backTo: string;
  backLabel: string;
  tag?: string;
  tagVariant?: 'success' | 'warning';
  compactHeader?: boolean;
  className?: string;
  contentClassName?: string;
  children: ReactNode;
  /** Optional tab navigation shown between the header and the content card. */
  tabs?: ReactNode;
  /** Extra content below the form card (e.g. the school directory). */
  below?: ReactNode;
}

export function FormPageLayout({
  title,
  subtitle,
  backTo,
  backLabel,
  tag,
  tagVariant = 'success',
  compactHeader = false,
  className,
  contentClassName,
  children,
  tabs,
  below,
}: FormPageLayoutProps) {
  return (
    <div className={cn('max-w-4xl space-y-5', className)}>
      <div>
        <div
          className={cn(
            compactHeader && 'flex flex-wrap items-center justify-between gap-x-4 gap-y-2',
          )}
        >
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-gray-600">
            <Link
              to={backTo}
              className="rounded outline-none hover:text-foreground hover:underline focus-visible:ring-4 focus-visible:ring-ring/40"
            >
              {backLabel}
            </Link>
            <span aria-hidden="true">/</span>
            <span className="font-medium">{title}</span>
          </nav>
          <Link
            to={backTo}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg text-xs font-medium outline-none hover:text-coral-700 focus-visible:ring-4 focus-visible:ring-ring/40',
              !compactHeader && 'mt-3',
            )}
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Back to {backLabel.toLowerCase()}
          </Link>
        </div>
        <h1 className="mt-4 flex flex-wrap items-center gap-3 text-2xl leading-tight font-bold">
          {title}
          {tag && <Badge variant={tagVariant}>{tag}</Badge>}
        </h1>
        <p className="mt-1 text-sm text-gray-600">{subtitle}</p>
      </div>
      {tabs}
      <section
        className={cn('rounded-2xl border border-gray-200 bg-white p-5 lg:p-6', contentClassName)}
      >
        {children}
      </section>
      {below}
    </div>
  );
}
