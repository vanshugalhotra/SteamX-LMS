import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { cardClass } from '@/components/ui/card-styles';
import { PATHS } from '@/lib/paths';
import { cn } from '@/lib/utils';
import type { ClassSection } from '@/features/class-sections/types';
import { ClassSectionDeleteDialog } from './ClassSectionDeleteDialog';

/** Below the edit form, away from the save button. */
export function ClassSectionDeleteCard({ section }: { section: ClassSection }) {
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);

  return (
    <section
      aria-labelledby="delete-class-section-title"
      className={cn(cardClass, 'flex flex-wrap items-center justify-between gap-4')}
    >
      <div className="min-w-0 flex-1 basis-64">
        <h2
          id="delete-class-section-title"
          className="font-sans text-sm font-semibold text-neutral-900"
        >
          Added by mistake?
        </h2>
        <p className="mt-0.5 text-sm text-neutral-600">
          You can delete a class section only if it has no students, active or inactive.
        </p>
      </div>
      <Button
        type="button"
        variant="dangerOutline"
        onClick={() => {
          setConfirming(true);
        }}
      >
        Delete class section
      </Button>
      <ClassSectionDeleteDialog
        section={section}
        open={confirming}
        onDeleted={() => {
          void navigate(PATHS.admin.classSections, {
            replace: true,
            state: { discardChanges: true },
          });
        }}
        onClose={() => {
          setConfirming(false);
        }}
      />
    </section>
  );
}
