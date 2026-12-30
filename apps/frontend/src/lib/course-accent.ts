import { avatarTone } from '@/components/ui/avatar-tones';

/** The strong version of the course's colour, so it matches the course card. */
export function getCourseAccent(courseId: string) {
  return avatarTone(courseId).accent;
}
