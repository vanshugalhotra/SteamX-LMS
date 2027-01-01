import { School } from 'lucide-react';
import { AsyncSelect } from '@/components/ui/async-select';
import { useAnySchoolSearch, useSchoolNames } from '../queries';

/** School filter of a list, inside a `FilterBar`. An empty value means all schools. */
export function SchoolFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (schoolId: string) => void;
}) {
  return (
    <AsyncSelect
      aria-label="Filter by school"
      icon={School}
      value={value}
      onChange={onChange}
      useSearch={useAnySchoolSearch}
      initialLabel={useSchoolNames().get(value)}
      placeholder="All schools"
    />
  );
}
