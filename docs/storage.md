# Storage

Single source for how files are stored: buckets, keys, upload/download URLs, the submission tag
lifecycle, cleanup, and retention. Code: `apps/backend/src/storage/`. Other modules use only the
exported `StorageService` and `StorageCleanupQueueService`; tests swap in an in-memory fake.

## Buckets

Both buckets are private, block public access, are encrypted, HTTPS-only and versioned.

| Bucket    | Keys                                                                                                                                       | Access                                                      |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| `media`   | `spa/` (frontend build), `assets/<assetId>/<fileId>/...`; HLS output under `assets/<assetId>/<fileId>/hls/`                                | CloudFront OAC (SPA, signed-cookie HLS); API presigned URLs |
| `uploads` | `submissions/<schoolId>/pending/<assignmentId>/<studentId>/<uuid>.<ext>` and `submissions/<schoolId>/<submissionId>/<itemId>/<uuid>.<ext>` | API presigned URLs only; not behind CloudFront              |

Both allow browser `PUT` CORS from the app origin. The task role may write only `media/assets/*`
and `uploads/submissions/*`; the frontend deploy role may write only `media/spa/*`.

## Keys

Keys are built by the server from lowercase UUIDs and fixed segments: `assets|submissions`, a UUID,
then `[A-Za-z0-9._-]` segments (no `.`/`..`, at most 1024 bytes). User filenames never go into a key;
they stay in the database and only appear in `Content-Disposition`. Responses never expose keys.

## Uploads and downloads

- Upload URLs are presigned `PUT`s valid for 15 minutes. Content type, exact length and
  `If-None-Match: *` are signed, so a client cannot change size/type or overwrite an object; every
  retry needs a new key.
- Download URLs are presigned `GET`s, issued only after the caller's auth, role, school and
  subscription checks. TTL is set per caller (5–30 minutes; hard cap 12 hours). Students download
  their submission files (`attachment`); teachers open PDFs and images in the browser
  (`inline`) and download PPTX files (`attachment`).
- Each S3 call gets at most 2 attempts (one SDK retry), which limits how long a request can wait
  on a slow S3.
- Temporary S3 failures (throttling, timeouts with 5 s connect / 15 s socket limits, dropped
  connections, S3 5xx) return `503 STORAGE_UNAVAILABLE`, which is safe to retry. Configuration
  errors (access denied, missing bucket, bad credentials) return `500 INTERNAL_ERROR`, because a
  retry cannot fix them. A missing object is handled by the caller, for example
  `409 SUBMISSION_UPLOAD_NOT_COMPLETE`, including one that expires between the HEAD check and the
  read or copy (`StorageObjectNotFoundError`).

## Submission file lifecycle

1. A student upload goes to a `pending/` key tagged `submission-state=pending`.
2. On submit, the server checks the key belongs to that student, assignment and school, then the
   stored type, size (25 MiB cap) and magic bytes.
3. It copies the object to its final key and retags it `submission-state=final`. Only this
   pending-to-final copy is allowed.
4. The `uploads` lifecycle rule expires objects tagged `pending` after 1 day, so unsubmitted and
   already-copied pending files need no app cleanup.

## Cleanup queue

`storage_cleanup_queue` holds S3 deletions that must happen after a DB change commits:

- AFTER DELETE triggers queue `assets/<assetId>/<fileId>/` (prefix) for asset files and the exact
  key for submission files. School purge queues `submissions/<schoolId>/`. The app queues copied
  objects when a submission write fails.
- Before deleting a single file, the drain checks `submission_files`. If a saved submission still uses
  the file, it is kept and the entry is completed ("Storage cleanup kept a file still in use", `warn`).
  This covers a submit that was saved although the connection dropped before the reply.
- A partial unique index makes queuing idempotent while an entry is pending.
- The drain runs every 5 minutes (`storage-cleanup` job in `StorageCleanupScheduler`, off when
  `CLEANUP_ENABLED=false`), at most 1000 entries per run. An entry is eligible 75 minutes after
  it was queued (15-minute upload URL + 60-minute grace), because S3 accepts a `PUT` that started
  before its URL expired; this covers a 1 GiB video on a ~2.4 Mbps link.
- Deletes are idempotent, so concurrent drains are safe. Failures stay pending and are retried every
  run. A failing entry logs "Storage cleanup entry failed" once at `warn`, then once at `error`
  (`stuck: true`) when it is 6 h past `queuedAt`; retries in between are silent. Lines carry the entry id,
  `area` and the S3 error code, never the key or its school prefix. Pending count and oldest entry
  appear on the admin dashboard.

## Retention

Deletes only add delete markers. Noncurrent versions expire after 30 days, and incomplete multipart
uploads abort after 1 day, so purged data can remain in S3 for up to 30 days. Purged rows remain in
RDS automated backups for `dbBackupRetentionDays` (staging: 1 day) and in any manual snapshot until
it is deleted. Recovery: [Backup and restore](./operations/runbooks/backup-restore.md).
