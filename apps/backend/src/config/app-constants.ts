/** Fixed database and media behavior. Unit suffixes identify time-based values. */

// Database (milliseconds).
export const DB_CONNECTION_TIMEOUT_MILLISECONDS = 5_000;
export const DB_STATEMENT_TIMEOUT_MILLISECONDS = 15_000;

export const UPLOAD_URL_TTL = 900;
export const UPLOAD_URL_LATE_PUT_GRACE_SECONDS = 5 * 60;

export const ASSET_LIMITS_BYTES = {
  image: 10 * 1024 * 1024, // bytes
  pdf: 50 * 1024 * 1024, // bytes
  video: 1024 * 1024 * 1024, // bytes
} as const;

export const ASSET_ACCESS_TTL_SECONDS = {
  image: 600,
  pdf: 1800,
} as const;

export const CLEANUP_INTERVAL = 300;
export const CLEANUP_BATCH_MAX = 50;
export const ASSET_STALE_FILE_AFTER = 24;

export const MEDIA_COOKIE_TTL = 7_200;

export const HLS_SEGMENT_SECONDS = 6;
export const HLS_RENDITIONS = [720, 480] as const;
export const MEDIACONVERT_POLL_INTERVAL = 30;
export const VIDEO_PROCESSING_TIMEOUT = 120;
