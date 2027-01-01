import { cn } from '@/lib/utils';
import { LessonIcon } from '../lesson-icons';
import type { TocHeading } from './lesson-headings';

export function ContentsList({
  id,
  headings,
  activeHeading,
  open,
  card,
  onToggle,
  onNavigate,
}: {
  id: string;
  headings: TocHeading[];
  activeHeading: string;
  open: boolean;
  card: boolean;
  onToggle: () => void;
  onNavigate: (heading: TocHeading) => void;
}) {
  const minLevel = Math.min(...headings.map((heading) => heading.level));
  return (
    <aside
      className={cn('lx-toc', !card && 'sticky top-[calc(var(--lx-sticky-offset,0px)+16px)]')}
      data-card={card ? '' : undefined}
    >
      <button
        type="button"
        className="lx-toc-toggle"
        aria-label={`${open ? 'Collapse' : 'Expand'} lesson contents`}
        aria-expanded={open}
        aria-controls={`${id}-contents-nav`}
        onClick={onToggle}
      >
        <LessonIcon name="contents" />
        <span>
          Contents
          {card && <span className="lx-toc-count">{` · ${String(headings.length)} sections`}</span>}
        </span>
        <LessonIcon name="down" className="lx-chev" />
      </button>
      <nav id={`${id}-contents-nav`} aria-label="Lesson contents" hidden={!open}>
        <ol>
          {headings.map((heading) => (
            <li key={heading.id} className={`lx-l${String(Math.min(heading.level - minLevel, 2))}`}>
              <a
                href={`#${heading.id}`}
                aria-current={activeHeading === heading.id ? 'location' : undefined}
                onClick={(event) => {
                  event.preventDefault();
                  onNavigate(heading);
                }}
              >
                {heading.label}
              </a>
            </li>
          ))}
        </ol>
      </nav>
    </aside>
  );
}
