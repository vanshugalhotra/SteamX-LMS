# Assets

Central media library (images, PDFs, videos) that lesson blocks reference. Code:
`apps/backend/src/assets/`. Only Admin (`asset.read`, `asset.write`) uses these routes; teachers and
students reach files only through released lessons (see [Access & scope](./access.md)). Storage
keys, buckets and the cleanup queue: [Storage](./storage.md).

## Model

- An `asset` is the stable identity that blocks reference (`type`, `title`, `ACTIVE`/`ARCHIVED`).
  Archived assets keep serving but cannot be newly referenced.
- An `asset_file` is one upload attempt. At most one file per asset is `READY` (partial unique
  index); that file is served. There is no version history: replacing a file overwrites it.
- The server generates asset and file IDs. The original is stored at
  `assets/<assetId>/<fileId>/original`; video HLS output goes under `.../hls/`.

## Upload flow

1. `POST /assets` (or `POST /assets/:id/files` to replace) validates type, MIME and size, creates an
   `UPLOADING` row and returns a presigned `PUT` (15 min).
2. The client uploads, then calls `POST /assets/:id/files/:fileId/complete`. Before the object
   exists, or if it disappears after the size check, this returns `409 UPLOAD_NOT_COMPLETE`.
3. `complete` checks the stored size, content type and leading bytes, then moves the file
   `UPLOADING -> UPLOADED -> PROCESSING`. Images and PDFs become `READY` in the same request. A
   repeated `complete` returns the current state. If that request dies mid-way, asset cleanup marks
   the image/PDF `FAILED` (`PROCESSING_TIMED_OUT`) after 60 minutes, so replace and delete work again.
4. For videos, `complete` submits a MediaConvert job (480p and 720p HLS, 6 s segments) and the file
   stays `PROCESSING`. A poller checks jobs every 30 s and makes the file `READY`, or `FAILED` on job
   error or after 120 minutes. A timed-out job is cancelled first so that no output lands later.
   Each failed video logs one `error` ("Video processing failed") with asset, file, job and reason; a
   `GetJob` call that keeps failing logs one `warn` per file until the timeout.
5. If submitting the job fails (after the AWS SDK's own retries), the file becomes `FAILED` with
   `PROCESSING_FAILED`. The admin retries by uploading again (`POST /assets/:id/files`).

Becoming `READY` deletes the previous `READY` row in the same transaction; its storage prefix is
queued for cleanup by a trigger. It also updates the asset's `updatedAt`. A failed replacement leaves
the old file serving. Library list and detail return the serving file as `file`, and a newer running
or failed attempt as `replacement` (`status`, `lastError`; null when there is none). Replace and
delete return `409 REPLACEMENT_IN_PROGRESS` while a file is `UPLOADED` or `PROCESSING`.

## File `lastError` codes

A `FAILED` file carries one of: `SIZE_MISMATCH`, `TYPE_MISMATCH`, `FILE_TOO_LARGE`,
`CONTENT_NOT_RECOGNIZED`, `ASSET_TYPE_NOT_SUPPORTED`, `PROCESSING_FAILED`,
`MEDIACONVERT_JOB_FAILED`, `PROCESSING_TIMED_OUT`. Clients branch on these values; no internal
error text is stored.

## Serving

- Admin preview: `GET /assets/:id/access`. Images (10 min) and PDFs (30 min) get a presigned URL;
  videos get a CloudFront playlist URL plus signed cookies scoped to that file's `hls/` path (2 h).
- Lesson playback for teachers and students goes through the learning module, which checks
  subscription, release and audience before calling `AssetAccessService.issueForFile`.

## Background jobs

Both run in every API task and are idempotent, so tasks need no coordination.

| Job                          | Interval | Does                                                                                                                                                                                      |
| ---------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mediaconvert-status-poller` | 30 s     | Up to 20 oldest `PROCESSING` videos: ready, fail, or cancel and fail on timeout. `MEDIACONVERT_POLL_ENABLED`.                                                                             |
| `asset-cleanup`              | 5 min    | Fails image/PDF files `PROCESSING` for over 60 min, deletes non-`READY`, non-`PROCESSING` files untouched for 24 h, then assets with no files and no block references. `CLEANUP_ENABLED`. |

S3 objects are removed by the storage job `storage-cleanup`, not by these jobs.

## Limits

Images 10 MiB (`jpeg`, `png`, `webp`), PDFs 50 MiB, videos 1 GiB (`mp4`), minimum 16 bytes. PPTX
stays in the enum but is not accepted.

## Library list

`GET /assets`: `q` matches the title; filters `type`, `status` (default ACTIVE) and `fileStatus`; sort
`created` (default, newest first), `title` or `updated`. `fileStatus` matches any attempt, so an asset
with a live file and a failed replacement is listed under both `READY` and `FAILED`; the admin library's
file status tabs count it in both, and the card says why. Shared rules for `q`, `sort` and `order` are in [Architecture](./architecture/architecture.md#list-queries).
