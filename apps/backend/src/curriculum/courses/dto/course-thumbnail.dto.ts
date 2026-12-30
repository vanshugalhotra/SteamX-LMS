import { ApiProperty } from '@nestjs/swagger';

/** Ready-made thumbnails. The frontend draws one picture, in its own colour, for each name. */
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

/** An object, so an uploaded image can be added later without changing `key`. */
export class CourseThumbnailDto {
  @ApiProperty({
    type: String,
    enum: COURSE_THUMBNAIL_KEYS,
    nullable: true,
    description: 'Null when no thumbnail was chosen; clients then pick a default.',
  })
  key!: string | null;
}
