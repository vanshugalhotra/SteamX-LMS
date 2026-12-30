import { PreviewCover } from '@/components/form/PreviewCover';
import { avatarTone, INACTIVE_TONE } from '@/components/ui/avatar-tones';
import type { Course } from '../model/types';

/** Decorative cover with a small robot. Grey means the course is archived. */
export function CourseCover({ course }: { course: Pick<Course, 'id' | 'status'> }) {
  const tone = course.status === 'ARCHIVED' ? INACTIVE_TONE : avatarTone(course.id);

  return (
    <PreviewCover tone={tone}>
      {/* A flask. */}
      <path d="M312 78h16v14l13 20q2 4-3 4h-36q-5 0-3-4l13-20z" className="fill-white" />
      <path d="M307 100h26l8 12q2 4-3 4h-36q-5 0-3-4z" className={tone.solid} />
      <rect x="309" y="74" width="22" height="5" rx="2" className="fill-neutral-700" />

      {/* The robot: antenna, ears, head, arms, legs, body. */}
      <rect x="399" y="22" width="2" height="14" className="fill-neutral-700" />
      <circle cx="400" cy="20" r="5" className={tone.solid} />
      <rect x="367" y="46" width="66" height="14" rx="4" className="fill-neutral-700" />
      <rect x="373" y="34" width="54" height="38" rx="10" className={tone.solid} />
      <rect x="380" y="42" width="40" height="22" rx="7" className="fill-white" />
      <g className="fill-neutral-900">
        <circle cx="391" cy="51" r="3" />
        <circle cx="409" cy="51" r="3" />
        <path d="M394 57h12a6 4 0 0 1-12 0z" />
      </g>
      <rect x="367" y="79" width="8" height="24" rx="4" className="fill-neutral-700" />
      <rect x="425" y="79" width="8" height="24" rx="4" className="fill-neutral-700" />
      <rect x="386" y="102" width="9" height="14" className="fill-neutral-700" />
      <rect x="405" y="102" width="9" height="14" className="fill-neutral-700" />
      <rect x="378" y="75" width="44" height="31" rx="7" className={tone.solid} />
      <circle cx="400" cy="90" r="7" className="fill-white" />
    </PreviewCover>
  );
}
