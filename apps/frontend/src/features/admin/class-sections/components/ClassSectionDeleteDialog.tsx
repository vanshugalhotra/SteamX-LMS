import { DeleteDialog } from '@/components/ui/delete-dialog';
import { classSectionLabel, type ClassSection } from '@/features/class-sections/types';
import { useDeleteClassSection } from '@/features/class-sections/queries';

interface ClassSectionDeleteDialogProps {
  section: ClassSection;
  open: boolean;
  onDeleted?: () => void;
  onClose: () => void;
}

export function ClassSectionDeleteDialog({
  section,
  open,
  onDeleted,
  onClose,
}: ClassSectionDeleteDialogProps) {
  const remove = useDeleteClassSection();

  return (
    <DeleteDialog
      open={open}
      resource="Class section"
      name={classSectionLabel(section)}
      description="Only a class section with no students can be deleted."
      inUseMessage="This class still has students, including inactive ones. Move them to another class first."
      onDelete={() => remove.mutateAsync(section.id)}
      onDeleted={onDeleted}
      onClose={onClose}
    />
  );
}
