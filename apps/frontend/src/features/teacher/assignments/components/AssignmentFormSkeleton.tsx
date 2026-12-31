import { Skeleton } from '@/components/ui/skeleton';

export function AssignmentFormSkeleton() {
  return (
    <div role="status" aria-label="Loading assignment" className="space-y-6">
      <Skeleton className="h-96" />
      <Skeleton className="h-56" />
    </div>
  );
}
