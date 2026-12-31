import { BookOpen } from 'lucide-react';
import { AsyncSelect } from '@/components/ui/async-select';
import { staticOptionSearch } from '@/components/ui/async-select-utils';
import { useCourses } from '../queries';

interface CourseFilterProps {
  /** Course id, or empty for all courses. */
  value: string;
  onChange: (courseId: string) => void;
}

/** Course filter of a list, inside a `FilterBar`. */
export function CourseFilter({ value, onChange }: CourseFilterProps) {
  const { data, isPending, isError } = useCourses({ page: 1, limit: 100, q: '' });
  const options = (data?.items ?? []).map(({ id, title }) => ({ value: id, label: title }));

  return (
    <AsyncSelect
      aria-label="Filter by course"
      icon={BookOpen}
      value={value}
      onChange={onChange}
      useSearch={(search) => ({ ...staticOptionSearch(options, search), isPending, isError })}
      initialLabel={options.find((option) => option.value === value)?.label}
      placeholder="All courses"
    />
  );
}
