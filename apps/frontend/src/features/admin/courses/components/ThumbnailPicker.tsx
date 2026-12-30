import { useId } from 'react';
import { CircleCheck } from 'lucide-react';
import { CourseCover } from '@/components/course/CourseCover';
import {
  COURSE_THUMBNAIL_KEYS,
  COURSE_THUMBNAILS,
  type CourseThumbnailKey,
} from '@/components/course/course-thumbnails';

interface ThumbnailPickerProps {
  value: CourseThumbnailKey;
  onChange: (key: CourseThumbnailKey) => void;
  disabled?: boolean;
}

/** The section title above it says "Thumbnail". */
export function ThumbnailPicker({ value, onChange, disabled }: ThumbnailPickerProps) {
  const name = useId();

  return (
    <fieldset role="radiogroup" disabled={disabled} className="mb-5 min-w-0">
      <legend className="sr-only">Thumbnail</legend>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {COURSE_THUMBNAIL_KEYS.map((key) => (
          <label
            key={key}
            className="group relative cursor-pointer overflow-hidden rounded-lg border border-border bg-white transition-colors hover:border-neutral-400 has-checked:border-primary has-checked:ring-1 has-checked:ring-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-disabled:cursor-not-allowed has-disabled:opacity-60 motion-reduce:transition-none"
          >
            <input
              type="radio"
              name={name}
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
            <span className="block px-3 py-2 text-sm font-medium text-neutral-900">
              {COURSE_THUMBNAILS[key].label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
