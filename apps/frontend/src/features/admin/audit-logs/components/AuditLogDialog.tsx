import { useRef, useState, type ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';
import { ListToolbar } from '@/components/list/ListToolbar';
import { AvatarInitial } from '@/components/ui/avatar-initial';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { Modal } from '@/components/ui/modal';
import { PATHS } from '@/lib/paths';
import { EVENTS } from '../config/audit-events';
import { TARGETS } from '../config/audit-logs.config';
import {
  changeRows,
  detailRows,
  recordEvent,
  actionLabel,
  specificAction,
  valueRows,
  type DetailRow,
  type ValueRow,
} from '../model/audit-display';
import type { AuditLog, AuditTargetType } from '../model/types';
import { useAuditLogs } from '../queries';
import { AuditValue } from './AuditValue';
import { ChangeCard } from './ChangeCard';
import { EntryFacts } from './EntryFacts';
import { EventBadge } from './EventBadge';
import { RecordHistory } from './RecordHistory';

const HISTORY_SIZE = 5;
/** Details that name people, shown with their avatar. */
const PEOPLE_FIELDS = new Set(['student', 'students', 'teacher']);

/** Users are left out: their page depends on the role, which an entry does not have. */
const RECORD_PATHS: Partial<Record<AuditTargetType, (id: string) => string>> = {
  school: PATHS.admin.schoolView,
  class_section: PATHS.admin.classSectionEdit,
  subscription: PATHS.admin.subscriptionEdit,
  delivery: PATHS.admin.deliveryStudents,
  course: PATHS.admin.courseCurriculum,
  lesson: PATHS.admin.lessonEdit,
  asset: PATHS.admin.assetView,
  assignment_template: PATHS.admin.assignmentTemplateEdit,
};

interface AuditLogDialogProps {
  entry: AuditLog;
  schoolNames: ReadonlyMap<string, string>;
  /** Shows another entry of the same record in this dialog. */
  onSelect: (entry: AuditLog) => void;
  onShowHistory: () => void;
  /** Lists everything the person who made this change has changed. */
  onShowActor: () => void;
  onClose: () => void;
}

/**
 * One audit entry in full, with the history of its record on a second tab. Mount it only while open.
 */
export function AuditLogDialog({
  entry,
  schoolNames,
  onSelect,
  onShowHistory,
  onShowActor,
  onClose,
}: AuditLogDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const mainRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<'change' | 'history'>('change');
  const history = useAuditLogs({ page: 1, limit: HISTORY_SIZE, q: '', targetId: entry.target.id });
  const { target, actor } = entry;
  const event = recordEvent(entry);
  const { label, icon, solid, band } = EVENTS[event];
  const targetLabel = TARGETS[target.type].label.toLowerCase();
  const action = specificAction(entry.action);
  const changes = changeRows(entry);
  const details = detailRows(entry);
  const schoolName = entry.schoolId ? schoolNames.get(entry.schoolId) : undefined;
  // A deletion is always the newest entry of its record.
  const stillExists =
    history.data && !history.data.items.some((item) => recordEvent(item) === 'deleted');
  const recordPath = stillExists && RECORD_PATHS[target.type]?.(target.id);

  return (
    <Modal
      open
      size="xl"
      dialogRef={dialogRef}
      icon={icon}
      iconClass={solid}
      bandClass={band}
      title={target.name}
      description={
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-neutral-800">
          <EventBadge event={event} />
          <span>
            <strong className="font-semibold">{actor.name}</strong> {label.toLowerCase()} this{' '}
            {targetLabel}
            {action && ` · ${action}`}
          </span>
        </span>
      }
      onClose={onClose}
      footer={
        <>
          {recordPath && (
            <ButtonLink variant="secondary" to={recordPath}>
              <ExternalLink aria-hidden="true" />
              Open {targetLabel}
            </ButtonLink>
          )}
          <Button onClick={() => dialogRef.current?.close()}>Done</Button>
        </>
      }
    >
      {/* Reaches the edges of the dialog, from the coloured band down to the buttons. */}
      <div className="-mx-5 -mt-5 -mb-6 grid sm:-mx-6 md:grid-cols-[17rem_minmax(0,1fr)]">
        <EntryFacts
          entry={entry}
          schoolName={schoolName}
          onShowActor={() => {
            dialogRef.current?.close();
            onShowActor();
          }}
        />

        <div
          ref={mainRef}
          tabIndex={-1}
          className="min-w-0 px-5 pt-2 pb-6 outline-none sm:px-6 md:min-h-96"
        >
          <div className="border-b border-neutral-200">
            <ListToolbar
              filters={[
                { value: 'change', label: 'This change' },
                { value: 'history', label: 'Record history', count: history.data?.total },
              ]}
              filter={view}
              onFilterChange={setView}
              filterLabel="Choose what to show"
            />
          </div>
          {view === 'change' ? (
            <div className="space-y-5 pt-5">
              {changes.length > 0 &&
                (event === 'modified' ? (
                  <Section title="What changed" count={changes.length}>
                    <ul className="space-y-3">
                      {changes.map((change) => (
                        <ChangeCard key={change.field} change={change} />
                      ))}
                    </ul>
                  </Section>
                ) : (
                  <Section title={event === 'added' ? 'Added with' : 'Last known values'}>
                    <ValueList rows={valueRows(entry)} />
                  </Section>
                ))}

              {details.map((detail) => (
                <Section
                  key={detail.field}
                  title={detail.label}
                  count={detail.values.length > 1 ? detail.values.length : undefined}
                >
                  <DetailChips detail={detail} />
                </Section>
              ))}

              {changes.length === 0 && details.length === 0 && (
                <Section title="What changed">
                  <p className="rounded-lg border border-border bg-neutral-50 px-4 py-3 text-sm text-neutral-700">
                    {actionLabel(entry.action)}. No values are recorded for this.
                  </p>
                </Section>
              )}
            </div>
          ) : (
            <RecordHistory
              entries={history.data?.items}
              total={history.data?.total ?? 0}
              isError={history.isError}
              currentId={entry.id}
              onSelect={(next) => {
                onSelect(next);
                setView('change');
                // The clicked row is gone, so the next Tab starts at the change it opened.
                mainRef.current?.focus();
              }}
              onShowAll={() => {
                dialogRef.current?.close();
                onShowHistory();
              }}
            />
          )}
        </div>
      </div>
    </Modal>
  );
}

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count?: number;
  children: ReactNode;
}) {
  return (
    <section>
      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
        {title}
        {count !== undefined && (
          <span className="min-w-5 rounded-full bg-primary-tint px-1.5 text-center text-xs leading-5 text-primary-dark">
            {count.toLocaleString()}
          </span>
        )}
      </h3>
      {children}
    </section>
  );
}

function ValueList({ rows }: { rows: ValueRow[] }) {
  return (
    <dl className="overflow-hidden rounded-lg border border-border text-sm">
      {rows.map(({ field, label, value }) => (
        <div
          key={field}
          className="grid gap-x-4 gap-y-1 px-4 py-2.5 odd:bg-neutral-50 sm:grid-cols-[10rem_minmax(0,1fr)]"
        >
          <dt className="text-neutral-600">{label}</dt>
          <dd className="min-w-0 font-medium whitespace-pre-line wrap-anywhere text-neutral-900">
            <AuditValue field={field} value={value} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Who or what else was involved, e.g. the enrolled students. */
function DetailChips({ detail: { field, values } }: { detail: DetailRow }) {
  return (
    <ul className="flex max-h-96 flex-wrap gap-2 overflow-y-auto text-sm">
      {values.map((value, index) => (
        <li
          key={index}
          className="flex min-w-0 items-center gap-2 rounded-lg border border-border bg-neutral-50 px-3 py-1.5 font-medium wrap-anywhere text-neutral-900"
        >
          {PEOPLE_FIELDS.has(field) && <AvatarInitial name={value} size="sm" />}
          {value}
        </li>
      ))}
    </ul>
  );
}
