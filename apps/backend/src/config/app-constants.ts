/** Fixed application behavior. Unit suffixes identify time-based and byte-based values. */

// Database
export const DB_CONNECTION_TIMEOUT_MILLISECONDS = 5_000;
export const DB_STATEMENT_TIMEOUT_MILLISECONDS = 15_000;

// Storage
export const UPLOAD_URL_TTL_SECONDS = 900;
export const UPLOAD_URL_LATE_PUT_GRACE_SECONDS = 5 * 60;
export const DOWNLOAD_URL_TTL_SECONDS = 300;

// Assets
export const ASSET_LIMITS_BYTES = {
  image: 10 * 1024 * 1024,
  pdf: 50 * 1024 * 1024,
  video: 1024 * 1024 * 1024,
} as const;
export const ASSET_ACCESS_TTL_SECONDS = {
  image: 600,
  pdf: 1800,
} as const;

// Cleanup
export const CLEANUP_INTERVAL_SECONDS = 300;
export const CLEANUP_BATCH_SIZE = 50;
export const ASSET_STALE_FILE_AFTER_HOURS = 24;

// Media
export const MEDIA_COOKIE_TTL_SECONDS = 7_200;
export const HLS_SEGMENT_SECONDS = 6;
export const HLS_RENDITIONS = [720, 480] as const;
export const MEDIACONVERT_POLL_INTERVAL_SECONDS = 30;
export const VIDEO_PROCESSING_TIMEOUT_MINUTES = 120;
