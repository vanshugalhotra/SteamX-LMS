import { useState } from 'react';
import { Link } from 'react-router';
import { SearchBox } from '@/components/list/ListToolbar';
import { contentsLabel } from '@/features/assignments/model/labels';
import type { AssignmentTemplateSummary } from '@/features/assignments/model/types';
import { cn } from '@/lib/utils';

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
  disabled,
  onSelect,
}: {
  templates: AssignmentTemplateSummary[];
  selectedId: string;
  /** Path of this delivery's copy, by template id. A template can be used once per delivery. */
  usedPaths: Map<string, string>;
  disabled: boolean;
  onSelect: (id: string) => void;
}) {
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const matches = templates.filter((template) =>
    [template.title, template.moduleTitle, template.lessonTitle]
      .join(' ')
      .toLowerCase()
      .includes(query),
  );

  return (
    <fieldset disabled={disabled} className="space-y-4">
      <legend className="mb-2 text-sm font-semibold text-brand-navy">Choose a template</legend>
      <SearchBox
        value={search}
        onChange={setSearch}
        label="Search templates"
        placeholder="Search by title, module or lesson"
        className="max-w-md"
      />
      {matches.length === 0 && (
        <p className="text-sm text-gray-600">No templates match your search.</p>
      )}
      {groupByModule(matches).map(([moduleTitle, group]) => (
        <section key={moduleTitle} className="space-y-2">
          <h3 className="text-sm font-semibold">{moduleTitle || 'Whole course'}</h3>
          {group.map((template) => {
            const usedPath = usedPaths.get(template.id);
            const text = (
              <span className="min-w-0">
                <span className="block font-semibold text-brand-navy">{template.title}</span>
                <span className="mt-1 block text-sm text-gray-600">
                  {[template.lessonTitle, contentsLabel(template)].filter(Boolean).join(' · ')}
                </span>
              </span>
            );
            if (usedPath) {
              return (
                <div
                  key={template.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4"
                >
                  {text}
                  <Link to={usedPath} className="text-sm underline underline-offset-2">
                    Already used in this delivery
                  </Link>
                </div>
              );
            }
            return (
              <label
                key={template.id}
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors focus-within:ring-4 focus-within:ring-ring/40',
                  selectedId === template.id
                    ? 'border-coral-500 bg-coral-50'
                    : 'border-gray-200 hover:border-gray-300',
                )}
              >
                <input
                  type="radio"
                  name="assignment-template"
                  value={template.id}
                  checked={selectedId === template.id}
                  onChange={() => {
                    onSelect(template.id);
                  }}
                  className="mt-1 size-4 accent-coral-600"
                  aria-label={`Use ${template.title}`}
                />
                {text}
              </label>
            );
          })}
        </section>
      ))}
    </fieldset>
  );
}
