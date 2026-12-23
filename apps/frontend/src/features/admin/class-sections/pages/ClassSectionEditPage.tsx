import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { RecordError } from '@/components/ui/record-error';
import { API_ERROR_CODE, getErrorMessage, hasErrorCode } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { useSchoolNames } from '../../schools/queries';
import { ClassSectionForm } from '../components/ClassSectionForm';
import { ClassSectionFormGrid, ClassSectionFormLayout } from '../components/ClassSectionFormLayout';
import { classSectionLabel } from '../model/types';
import { useClassSection, useDeleteClassSection } from '../queries';

export function ClassSectionEditPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { data: section, isPending, error, refetch } = useClassSection(id);
  const schoolNames = useSchoolNames();
  const remove = useDeleteClassSection();
  const [confirming, setConfirming] = useState(false);
  const backToList = () => {
    void navigate(PATHS.admin.classSections);
  };
  const schoolName = section ? (schoolNames.get(section.schoolId) ?? '') : '';

  const onDelete = () => {
    remove.mutate(id, {
      onSuccess: () => {
        toast.success('Class section deleted');
        void navigate(PATHS.admin.classSections, { state: { discardChanges: true } });
      },
      onError: (e) => {
        setConfirming(false);
        toast.error(
          hasErrorCode(e, API_ERROR_CODE.RESOURCE_IN_USE)
            ? 'Students are assigned to this class section, so it cannot be deleted.'
            : getErrorMessage(e),
          { id: 'class-section-delete-failed' },
        );
      },
    });
  };

  let content;
  if (isPending) {
    content = (
      <div
        className="h-48 rounded-xl bg-gray-100 motion-safe:animate-pulse"
        role="status"
        aria-label="Loading class section"
      />
    );
  } else if (error) {
    content = (
      <RecordError
        resource="Class section"
        error={error}
        backTo={PATHS.admin.classSections}
        backLabel="Back to class sections"
        onRetry={() => void refetch()}
      />
    );
  } else {
    content = (
      <ClassSectionForm
        key={section.id}
        section={section}
        schoolName={schoolName}
        onCancel={backToList}
        actions={
          <>
            <div className="mt-6 flex items-center justify-between gap-3 rounded-xl bg-gray-50 p-4">
              <p className="text-xs text-gray-600">
                Deleting is only possible when no student is assigned to this class section.
              </p>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setConfirming(true);
                }}
              >
                Delete
              </Button>
            </div>
            <ConfirmDialog
              open={confirming}
              tone="danger"
              title={`Delete ${classSectionLabel(section)}?`}
              description="The class section will be deleted permanently. This cannot be undone."
              confirmLabel="Delete"
              pending={remove.isPending}
              pendingLabel="Deleting…"
              onConfirm={onDelete}
              onCancel={() => {
                setConfirming(false);
              }}
            />
          </>
        }
      />
    );
  }

  if (isPending || error) {
    content = <ClassSectionFormGrid currentId={section?.id}>{content}</ClassSectionFormGrid>;
  }

  return (
    <ClassSectionFormLayout
      title="Edit class section"
      subtitle="Update the class and section name."
      tag={section ? classSectionLabel(section) : undefined}
      tagVariant="warning"
    >
      {content}
    </ClassSectionFormLayout>
  );
}
