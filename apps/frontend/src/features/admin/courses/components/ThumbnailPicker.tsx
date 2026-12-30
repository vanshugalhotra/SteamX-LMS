import { useId } from 'react';
import { CircleCheck } from 'lucide-react';
import { CourseCover } from '@/components/course/CourseCover';
import {
  COURSE_THUMBNAIL_KEYS,
  COURSE_THUMBNAILS,
  type CourseThumbnailKey,
} from '@/components/course/course-thumbnails';
import type { ThumbnailUsage } from '../model/thumbnail-usage';

interface ThumbnailPickerProps {
  value: CourseThumbnailKey | undefined;
  onChange: (key: CourseThumbnailKey) => void;
  /** How many other courses use each one. Missing while it loads or when it could not be loaded. */
  usage: ThumbnailUsage | undefined;
  disabled?: boolean;
}

export function ThumbnailPicker({ value, onChange, usage, disabled }: ThumbnailPickerProps) {
  const id = useId();

  return (
    <fieldset
      role="radiogroup"
      disabled={disabled}
      aria-describedby={`${id}-help`}
      className="mb-5 min-w-0"
    >
      <legend className="text-sm font-medium text-neutral-800">Thumbnail</legend>
      <p id={`${id}-help`} className="mt-1 mb-2 text-sm text-neutral-600">
        Students find a course by its picture and colour. Pick one that other courses don’t use.
      </p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {COURSE_THUMBNAIL_KEYS.map((key) => (
          <label
            key={key}
            className="group relative cursor-pointer overflow-hidden rounded-lg border border-border bg-white transition-colors hover:border-neutral-400 has-checked:border-primary has-checked:ring-1 has-checked:ring-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-disabled:cursor-not-allowed has-disabled:opacity-60 motion-reduce:transition-none"
          >
            <input
              type="radio"
              name={id}
              value={key}
              checked={value === key}
              onChange={() => {
                onChange(key);
              }}
              className="sr-only"
            />
            <CourseCover thumbnail={key} className="h-20" />
            <CircleCheck
              className="absolute top-1.5 right-1.5 hidden size-6 rounded-full bg-white text-primary group-has-checked:block"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span className="block px-3 py-2">
              <span className="block text-sm font-medium text-neutral-900">
                {COURSE_THUMBNAILS[key].label}
              </span>{' '}
              {usage && (
                <span className="block text-xs text-neutral-600">{usageText(usage[key])}</span>
              )}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function usageText(count: number) {
  if (count === 0) return 'Not used yet';
  return `Used by ${String(count)} ${count === 1 ? 'course' : 'courses'}`;
}
