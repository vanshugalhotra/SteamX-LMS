/** Dev-only component gallery (guide section 9). Every shared component in every state. */
import { Logo } from '@/components/Logo';
import { ActionsSection } from './ActionsSection';
import { DataSection } from './DataSection';
import { FeedbackSection } from './FeedbackSection';
import { FormsSection } from './FormsSection';
import { FoundationsSection } from './FoundationsSection';
import { NavigationSection } from './NavigationSection';

const SECTIONS = [
  { id: 'foundations', label: 'Foundations' },
  { id: 'actions', label: 'Buttons and actions' },
  { id: 'forms', label: 'Form controls' },
  { id: 'data', label: 'Data display' },
  { id: 'feedback', label: 'Feedback' },
  { id: 'navigation', label: 'Navigation' },
];

export function GalleryPage() {
  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <Logo className="h-10" />
          <h1 className="mt-4 text-2xl font-semibold">Component gallery</h1>
          <p className="mt-1 text-sm text-neutral-600">
            Dev only. Not built into production. Source of truth: docs/design/DESIGN.md.
          </p>
        </div>
      </header>
      <div className="mt-8 lg:grid lg:grid-cols-[180px_minmax(0,1fr)] lg:gap-10">
        <nav
          aria-label="Gallery sections"
          className="mb-8 lg:sticky lg:top-8 lg:mb-0 lg:self-start"
        >
          <ul className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
            {SECTIONS.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="block rounded-lg px-3 py-2 text-sm text-neutral-700 outline-none hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {section.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <main className="space-y-16">
          <FoundationsSection />
          <ActionsSection />
          <FormsSection />
          <DataSection />
          <FeedbackSection />
          <NavigationSection />
        </main>
      </div>
    </div>
  );
}
