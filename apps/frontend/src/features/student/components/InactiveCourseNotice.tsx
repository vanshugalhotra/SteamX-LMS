import { LockKeyhole } from 'lucide-react';

export function InactiveCourseNotice() {
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-2xl bg-brand-sun px-4 py-3 text-sm"
    >
      <LockKeyhole className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <p>
        Course access is unavailable while a subscription is inactive. Ask your school to renew it.
      </p>
    </div>
  );
}
