import { cn } from '@/lib/utils';

interface AboutSectionHeadingProps {
  title: string;
  subtitle: string;
  dot?: 'coral' | 'yellow' | 'teal';
}

const dots = {
  coral: 'bg-brand-primary',
  yellow: 'bg-brand-accent',
  teal: 'bg-brand-secondary',
};

export function AboutSectionHeading({
  title,
  subtitle,
  dot = 'coral',
}: AboutSectionHeadingProps) {
  return (
    <header>
      <h2 className="flex items-center gap-3 text-3xl leading-tight font-semibold tracking-tight md:text-4xl">
        <span
          aria-hidden="true"
          className={cn('size-7 flex-none rounded-full border-2 border-ink', dots[dot])}
        />
        {title}
      </h2>
      <p className="mt-2 mb-6 max-w-170 text-base font-medium md:text-lg">{subtitle}</p>
    </header>
  );
}
