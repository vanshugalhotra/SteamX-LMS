import { LivePreviewCard } from '@/components/form/LivePreviewCard';
import type { SchoolPalette } from '../config/school-palettes';
import type { SchoolFormValues } from '../model/schemas';
import { SchoolCardContent } from './SchoolCardContent';

interface SchoolLivePreviewProps {
  values: SchoolFormValues;
  /** A new school has no status or colour of its own yet. */
  isNew: boolean;
  palette: SchoolPalette;
  filledRequired: number;
  requiredFieldCount: number;
}

/** The school's card as it will look in the list, updated while typing. */
export function SchoolLivePreview({
  values,
  isNew,
  palette,
  filledRequired,
  requiredFieldCount,
}: SchoolLivePreviewProps) {
  return (
    <LivePreviewCard
      filledRequired={filledRequired}
      requiredFieldCount={requiredFieldCount}
      note={isNew ? 'The school gets its own cover colour when you create it.' : undefined}
    >
      <SchoolCardContent
        palette={palette}
        school={{
          ...values,
          name: values.name.trim() || 'Your new school',
          code: values.code.trim() || 'CODE',
          city: values.city.trim() || 'City',
          state: values.state.trim() || 'State',
          status: isNew ? undefined : values.status,
        }}
      />
    </LivePreviewCard>
  );
}
