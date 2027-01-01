/** Fixed application behavior. Unit suffixes identify time-based and byte-based values. */

// Database
export const DB_CONNECTION_TIMEOUT_MILLISECONDS = 5_000;
export const DB_STATEMENT_TIMEOUT_MILLISECONDS = 15_000;

// Storage
export const UPLOAD_URL_TTL_SECONDS = 900;
// S3 accepts a PUT that started before URL expiry;
export const UPLOAD_URL_LATE_PUT_GRACE_SECONDS = 60 * 60;
export const DOWNLOAD_URL_TTL_SECONDS = 300;

// Subscriptions
// Sanity cap for one term; far above any school's real need, and inside the INTEGER column.
export const MAX_DELIVERIES_PER_SUBSCRIPTION = 1_000;

// Submissions
export const MAX_SUBMISSION_FILE_BYTES = 25 * 1024 * 1024;

// When an admin is told about a subscription: on the dashboard and in the school report
export const EXPIRING_WINDOW_DAYS = 30;
export const RECENTLY_EXPIRED_WINDOW_DAYS = 60;
export const SETUP_GRACE_DAYS = 7;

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
// Image/PDF processing runs inside the complete request; older PROCESSING rows were interrupted.
export const ASSET_PROCESSING_TIMEOUT_MINUTES = 60;

// Media
export const MEDIA_COOKIE_TTL_SECONDS = 7_200;
export const HLS_SEGMENT_SECONDS = 6;
export const HLS_RENDITIONS = [720, 480] as const;
export const MEDIACONVERT_POLL_INTERVAL_SECONDS = 30;
export const VIDEO_PROCESSING_TIMEOUT_MINUTES = 120;
