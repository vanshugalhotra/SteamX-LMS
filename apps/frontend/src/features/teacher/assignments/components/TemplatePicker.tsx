/** Every template of the course, by module. A click on one starts a copy. */
import { useState } from 'react';
import { ChevronRight, LayoutTemplate } from 'lucide-react';
import { Link } from 'react-router';
import { CourseTint } from '@/components/course/CourseTint';
import { FilterBar } from '@/components/list/FilterBar';
import { ListEmptyState } from '@/components/list/ListStates';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { Badge } from '@/components/ui/badge';
import { stretchedLinkClass } from '@/components/ui/stretched-link';
import { QuestionTypeTile } from '@/features/assignments/components/QuestionTypeTile';
import { contentsLabel } from '@/features/assignments/model/labels';
import type { AssignmentTemplateSummary } from '@/features/assignments/model/types';
import { plural } from '@/lib/plural';
import { cn } from '@/lib/utils';

type UsageFilter = 'ALL' | 'NEW' | 'USED';

/** Whole-course templates first, then modules by title ("Module 2" before "Module 10"). */
function groupByModule(templates: AssignmentTemplateSummary[]) {
  const groups = new Map<string, AssignmentTemplateSummary[]>();
  for (const template of templates) {
    const title = template.moduleTitle ?? '';
    groups.set(title, [...(groups.get(title) ?? []), template]);
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));
}

export function TemplatePicker({
  templates,
  selectedId,
  usedPaths,
  tint,
  onSelect,
}: {
  templates: AssignmentTemplateSummary[];
  selectedId: string;
  /**
   * Path of this delivery's copy, by template id. A template can be used once per delivery.
   * Undefined until it is known.
   */
  usedPaths: Map<string, string> | undefined;
  /** Course colour of the module headers. */
  tint: string;
  onSelect: (id: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [usage, setUsage] = useState<UsageFilter>('ALL');
  const isUsed = ({ id }: AssignmentTemplateSummary) => usedPaths?.has(id) ?? false;
  const usedCount = templates.filter(isUsed).length;
  const query = search.trim().toLowerCase();
  const matches = templates.filter(
    (template) =>
      (usage === 'ALL' || isUsed(template) === (usage === 'USED')) &&
      [template.title, template.moduleTitle, template.lessonTitle]
        .join(' ')
        .toLowerCase()
        .includes(query),
  );

  return (
    <div className="space-y-6">
      <FilterBar
        tabs={
          usedPaths && (
            <ListToolbar<UsageFilter>
              variant="tabs"
              filterLabel="Filter templates"
              filters={[
                { value: 'ALL', label: 'All', count: templates.length },
                { value: 'NEW', label: 'Not used yet', count: templates.length - usedCount },
                { value: 'USED', label: 'Already used', count: usedCount },
              ]}
              filter={usage}
              onFilterChange={setUsage}
            />
          )
        }
      >
        <SearchBox
          value={search}
          onChange={setSearch}
          label="Search templates"
          placeholder="Search by title, module or lesson"
          className="min-w-60"
        />
      </FilterBar>
      {matches.length === 0 && (
        <ListEmptyState
          icon={LayoutTemplate}
          plural="templates"
          description="Ready-made assignments for this course."
          hasFilters
          onClearFilters={() => {
            setSearch('');
            setUsage('ALL');
          }}
        />
      )}
      {groupByModule(matches).map(([moduleTitle, group]) => (
        <section
          key={moduleTitle}
          aria-label={moduleTitle || 'Whole course'}
          className="overflow-hidden rounded-lg border border-border bg-white"
        >
          <div className="relative isolate flex items-baseline justify-between gap-4 border-b border-border px-4 py-3 sm:px-5">
            <CourseTint className={tint} />
            <h2 className="min-w-0 font-sans text-base font-semibold wrap-anywhere text-neutral-900">
              {moduleTitle || 'Whole course'}
            </h2>
            <p className="shrink-0 text-sm text-neutral-700">{plural(group.length, 'template')}</p>
          </div>
          <ul className="grid gap-3 p-4 md:grid-cols-2 sm:p-5">
            {group.map((template) => (
              <li key={template.id}>
                <TemplateCard
                  template={template}
                  usedPath={usedPaths?.get(template.id)}
                  isSelected={template.id === selectedId}
                  onSelect={onSelect}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function TemplateCard({
  template,
  usedPath,
  isSelected,
  onSelect,
}: {
  template: AssignmentTemplateSummary;
  usedPath: string | undefined;
  isSelected: boolean;
  onSelect: (id: string) => void;
}) {
  const { id, title, lessonTitle, itemTypes } = template;

  return (
    <div
      className={cn(
        'relative isolate flex h-full items-start gap-3 rounded-lg border p-4 transition-colors motion-reduce:transition-none',
        usedPath ? 'border-border bg-neutral-50' : 'border-neutral-300 hover:border-neutral-500',
        isSelected && 'border-primary',
      )}
    >
      {itemTypes.slice(0, 1).map((type) => (
        <QuestionTypeTile key={type} type={type} className="size-10" />
      ))}
      <div className="min-w-0 flex-1">
        <h3 className="font-sans text-base font-semibold wrap-anywhere text-neutral-900">
          {usedPath ? (
            <Link to={usedPath} className={stretchedLinkClass}>
              <span className="sr-only">Open</span> {title}
            </Link>
          ) : (
            <button
              type="button"
              className={cn(stretchedLinkClass, 'cursor-pointer text-left')}
              onClick={() => {
                onSelect(id);
              }}
            >
              <span className="sr-only">Use</span> {title}
            </button>
          )}
        </h3>
        {lessonTitle && (
          <p className="mt-0.5 text-sm wrap-anywhere text-neutral-700">Lesson: {lessonTitle}</p>
        )}
        <p className="mt-0.5 text-sm text-neutral-600">{contentsLabel(template)}</p>
        {usedPath && (
          <Badge variant="neutral" className="mt-2">
            Already used in this delivery
          </Badge>
        )}
        {isSelected && !usedPath && (
          <Badge variant="info" className="mt-2">
            Chosen now
          </Badge>
        )}
      </div>
      <ChevronRight
        className="size-5 shrink-0 self-center text-neutral-500"
        strokeWidth={1.75}
        aria-hidden="true"
      />
    </div>
  );
}
