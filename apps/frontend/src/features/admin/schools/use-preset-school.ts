import { useSearchParams } from 'react-router';
import { useSchool } from './queries';

/**
 * The school a create form starts with, from `?schoolId=`. A missing, unknown or inactive school
 * counts as none: the API only accepts new records for active schools.
 */
export function usePresetSchool() {
  const [params] = useSearchParams();
  const { data, isLoading } = useSchool(params.get('schoolId') ?? '');
  return { school: data?.status === 'ACTIVE' ? data : undefined, isLoading };
}
