import { pickColorById } from '@/lib/pick-color-by-id';

/** Mirrors COURSE_THUMBNAIL_KEYS in the backend. */
export const COURSE_THUMBNAIL_KEYS = [
  'robot',
  'rocket',
  'flask',
  'plant',
  'planet',
  'palette',
  'laptop',
  'bulb',
] as const;
export type CourseThumbnailKey = (typeof COURSE_THUMBNAIL_KEYS)[number];

/** What the API sends with a course. */
export interface CourseThumbnail {
  key: string | null;
}

export interface CourseThumbnailStyle {
  label: string;
  sky: string;
  hill: string;
  /** Main colour of the picture and of the ground. */
  solid: string;
  /** The main colour as a background, for the progress bar on the course card. */
  bar: string;
  /** The main colour as a line, for progress rings. */
  ring: string;
}

/** Each picture has its own colour, so students can spot a course by either one. */
export const COURSE_THUMBNAILS: Record<CourseThumbnailKey, CourseThumbnailStyle> = {
  robot: {
    label: 'Robot',
    sky: 'bg-teal-200',
    hill: 'fill-teal-300',
    solid: 'fill-teal-500',
    bar: 'bg-teal-500',
    ring: 'stroke-teal-500',
  },
  rocket: {
    label: 'Rocket',
    sky: 'bg-red-200',
    hill: 'fill-red-300',
    solid: 'fill-red-500',
    bar: 'bg-red-500',
    ring: 'stroke-red-500',
  },
  flask: {
    label: 'Flask',
    sky: 'bg-coral-200',
    hill: 'fill-coral-300',
    solid: 'fill-coral-500',
    bar: 'bg-coral-500',
    ring: 'stroke-coral-500',
  },
  plant: {
    label: 'Plant',
    sky: 'bg-green-200',
    hill: 'fill-green-300',
    solid: 'fill-green-500',
    bar: 'bg-green-500',
    ring: 'stroke-green-500',
  },
  planet: {
    label: 'Planet',
    sky: 'bg-purple-200',
    hill: 'fill-purple-300',
    solid: 'fill-purple-500',
    bar: 'bg-purple-500',
    ring: 'stroke-purple-500',
  },
  palette: {
    label: 'Palette',
    sky: 'bg-magenta-200',
    hill: 'fill-magenta-300',
    solid: 'fill-magenta-500',
    bar: 'bg-magenta-500',
    ring: 'stroke-magenta-500',
  },
  laptop: {
    label: 'Laptop',
    sky: 'bg-blue-200',
    hill: 'fill-blue-300',
    solid: 'fill-blue-500',
    bar: 'bg-blue-500',
    ring: 'stroke-blue-500',
  },
  bulb: {
    label: 'Light bulb',
    sky: 'bg-yellow-200',
    hill: 'fill-yellow-300',
    solid: 'fill-yellow-500',
    bar: 'bg-yellow-500',
    ring: 'stroke-yellow-500',
  },
};

function isThumbnailKey(key: string | null): key is CourseThumbnailKey {
  return COURSE_THUMBNAIL_KEYS.some((known) => known === key);
}

/** A course with no thumbnail, or one this version does not know, always gets the same default. */
export function courseThumbnailKey(course: {
  id: string;
  thumbnail: CourseThumbnail;
}): CourseThumbnailKey {
  const { key } = course.thumbnail;
  return isThumbnailKey(key) ? key : pickColorById(COURSE_THUMBNAIL_KEYS, course.id);
}
