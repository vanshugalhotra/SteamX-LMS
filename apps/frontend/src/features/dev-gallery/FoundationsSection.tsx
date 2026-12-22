import { cn } from '@/lib/utils';
import { Demo, GallerySection } from './gallery-layout';

interface Swatch {
  name: string;
  className: string;
  note?: string;
}

// Class names are written out in full so Tailwind can find them.
const BRAND: Swatch[] = [
  { name: 'primary', className: 'bg-primary', note: 'Main action, links, focus, selected' },
  { name: 'primary-dark', className: 'bg-primary-dark', note: 'Hover, pressed, text on tint' },
  { name: 'primary-tint', className: 'bg-primary-tint', note: 'Selected rows, soft highlight' },
  { name: 'secondary', className: 'bg-secondary', note: 'Wordmark ink; brand surfaces only' },
  { name: 'accent', className: 'bg-accent', note: 'Progress, completion moments' },
  { name: 'accent-ink', className: 'bg-accent-ink', note: 'Accent text on tint' },
  { name: 'accent-tint', className: 'bg-accent-tint', note: 'Accent badge background' },
];

const NEUTRALS: Swatch[] = [
  { name: 'neutral-50', className: 'bg-neutral-50', note: 'Page background' },
  { name: 'neutral-100', className: 'bg-neutral-100', note: 'Muted fill, hover' },
  { name: 'neutral-200', className: 'bg-neutral-200', note: 'Borders' },
  { name: 'neutral-300', className: 'bg-neutral-300', note: 'Button borders' },
  { name: 'neutral-400', className: 'bg-neutral-400', note: 'Input borders (3:1)' },
  { name: 'neutral-500', className: 'bg-neutral-500', note: 'Muted text' },
  { name: 'neutral-600', className: 'bg-neutral-600', note: 'Secondary text' },
  { name: 'neutral-700', className: 'bg-neutral-700' },
  { name: 'neutral-800', className: 'bg-neutral-800', note: 'Body text' },
  { name: 'neutral-900', className: 'bg-neutral-900', note: 'Headings' },
];

const SEMANTIC: { tone: string; swatches: Swatch[] }[] = [
  {
    tone: 'Success',
    swatches: [
      { name: 'success', className: 'bg-success' },
      { name: 'success-ink', className: 'bg-success-ink' },
      { name: 'success-tint', className: 'bg-success-tint' },
    ],
  },
  {
    tone: 'Warning',
    swatches: [
      { name: 'warning', className: 'bg-warning' },
      { name: 'warning-ink', className: 'bg-warning-ink' },
      { name: 'warning-tint', className: 'bg-warning-tint' },
    ],
  },
  {
    tone: 'Danger',
    swatches: [
      { name: 'danger', className: 'bg-danger' },
      { name: 'danger-ink', className: 'bg-danger-ink' },
      { name: 'danger-tint', className: 'bg-danger-tint' },
    ],
  },
  {
    tone: 'Info',
    swatches: [
      { name: 'info', className: 'bg-info' },
      { name: 'info-ink', className: 'bg-info-ink' },
      { name: 'info-tint', className: 'bg-info-tint' },
    ],
  },
];

const LOGO: Swatch[] = [
  { name: 'logo-orange', className: 'bg-logo-orange' },
  { name: 'logo-red', className: 'bg-logo-red' },
  { name: 'logo-magenta', className: 'bg-logo-magenta' },
  { name: 'logo-purple', className: 'bg-logo-purple' },
  { name: 'logo-blue', className: 'bg-logo-blue' },
  { name: 'logo-cyan', className: 'bg-logo-cyan' },
  { name: 'logo-teal', className: 'bg-logo-teal' },
  { name: 'logo-yellow', className: 'bg-logo-yellow' },
  { name: 'logo-ink', className: 'bg-logo-ink' },
];

const CATEGORY: Swatch[] = [
  { name: 'coral-100', className: 'bg-coral-100' },
  { name: 'coral-500', className: 'bg-coral-500' },
  { name: 'teal-100', className: 'bg-teal-100' },
  { name: 'teal-500', className: 'bg-teal-500' },
  { name: 'yellow-100', className: 'bg-yellow-100' },
  { name: 'yellow-500', className: 'bg-yellow-500' },
  { name: 'magenta-100', className: 'bg-magenta-100' },
  { name: 'magenta-500', className: 'bg-magenta-500' },
];

const TYPE_SCALE = [
  { name: 'text-2xl · 32px · heading', className: 'font-heading text-2xl font-semibold' },
  { name: 'text-xl · 24px · heading', className: 'font-heading text-xl font-semibold' },
  { name: 'text-lg · 18px', className: 'text-lg font-medium' },
  { name: 'text-base · 16px · student reading', className: 'text-base' },
  { name: 'text-sm · 14px · UI default', className: 'text-sm' },
  { name: 'text-xs · 12px · meta, table headers', className: 'text-xs' },
];

const SPACING = [
  { px: 4, className: 'w-1' },
  { px: 8, className: 'w-2' },
  { px: 12, className: 'w-3' },
  { px: 16, className: 'w-4' },
  { px: 24, className: 'w-6' },
  { px: 32, className: 'w-8' },
  { px: 48, className: 'w-12' },
  { px: 64, className: 'w-16' },
];

function SwatchGrid({ swatches }: { swatches: Swatch[] }) {
  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
      {swatches.map((swatch) => (
        <li key={swatch.name} className="min-w-0">
          <div className={cn('h-12 rounded-lg border border-neutral-900/10', swatch.className)} />
          <p className="mt-2 font-mono text-xs text-neutral-800">{swatch.name}</p>
          {swatch.note && <p className="text-xs text-neutral-500">{swatch.note}</p>}
        </li>
      ))}
    </ul>
  );
}

export function FoundationsSection() {
  return (
    <GallerySection
      id="foundations"
      title="Foundations"
      description="Every value comes from src/index.css. Reasons and contrast checks are in docs/design/DESIGN.md."
    >
      <Demo title="Brand">
        <SwatchGrid swatches={BRAND} />
      </Demo>
      <Demo title="Neutrals (warm)">
        <SwatchGrid swatches={NEUTRALS} />
      </Demo>
      <Demo title="Semantic: solid, ink (text), tint (background)" className="space-y-6">
        {SEMANTIC.map(({ tone, swatches }) => (
          <div key={tone}>
            <p className="mb-2 text-sm font-medium">{tone}</p>
            <SwatchGrid swatches={swatches} />
          </div>
        ))}
      </Demo>
      <Demo title="Logo palette (decorative only: icons and category tiles, never text)">
        <SwatchGrid swatches={LOGO} />
      </Demo>
      <Demo title="Category tints (courses, avatars, asset types)">
        <SwatchGrid swatches={CATEGORY} />
      </Demo>
      <Demo title="Type scale: Poppins headings, Inter body" className="space-y-4">
        {TYPE_SCALE.map((item) => (
          <div
            key={item.name}
            className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-6"
          >
            <span className="w-64 shrink-0 font-mono text-xs text-neutral-500">{item.name}</span>
            <span className={item.className}>
              Robotics Foundations: build your first line follower
            </span>
          </div>
        ))}
        <p className="max-w-[70ch] text-base text-neutral-800">
          Body text sits at 16px with a 1.5 line height and stops at about 70 characters per line,
          so students can follow a paragraph without losing their place.
        </p>
      </Demo>
      <Demo title="Spacing, radius and elevation" className="grid gap-8 md:grid-cols-3">
        <div className="space-y-2">
          {SPACING.map((step) => (
            <div key={step.px} className="flex items-center gap-3">
              <span className="w-8 text-right font-mono text-xs text-neutral-500">{step.px}</span>
              <span className={cn('h-3 rounded-sm bg-primary', step.className)} />
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-start gap-4">
          <div className="grid size-20 place-items-center rounded-lg border border-border bg-neutral-50 text-xs text-neutral-600">
            8px
          </div>
          <div className="grid size-20 place-items-center rounded-sm border border-border bg-neutral-50 text-xs text-neutral-600">
            4px badge
          </div>
          <div className="grid size-20 place-items-center rounded-full border border-border bg-neutral-50 text-xs text-neutral-600">
            Avatar
          </div>
        </div>
        <div className="flex flex-wrap items-start gap-4">
          <div className="grid h-20 w-32 place-items-center rounded-lg border border-border bg-white text-xs text-neutral-600">
            Border (default)
          </div>
          <div className="grid h-20 w-32 place-items-center rounded-lg border border-border bg-white text-xs text-neutral-600 shadow-overlay">
            Overlay shadow
          </div>
        </div>
      </Demo>
    </GallerySection>
  );
}
