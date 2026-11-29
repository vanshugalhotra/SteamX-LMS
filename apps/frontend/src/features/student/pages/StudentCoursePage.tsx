import { BookOpen } from 'lucide-react';
import { useParams } from 'react-router';
import { ButtonLink } from '@/components/ui/button-link';
import { PATHS } from '@/lib/paths';

export function StudentCoursePage() {
  const { deliveryId } = useParams();

  return (
    <section className="mx-auto grid max-w-2xl justify-items-center gap-4 rounded-3xl border border-gray-200 bg-white px-6 py-14 text-center">
      <span className="grid size-14 place-items-center rounded-full bg-teal-100">
        <BookOpen className="size-7" aria-hidden="true" />
      </span>
      <h1 className="text-xl font-semibold">Course learning is coming soon</h1>
      <p className="max-w-lg text-sm text-gray-600">
        Course outlines and lesson content are not part of this release.
      </p>
      {deliveryId && (
        <ButtonLink to={PATHS.student.courses} variant="default" className="mt-2">
          Back to courses
        </ButtonLink>
      )}
    </section>
  );
}
