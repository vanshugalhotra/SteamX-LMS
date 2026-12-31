# Decisions

Read this before you change a rule below. Each entry gives the decision, the reason and the
consequence.

## Data and rules

**The database is the final authority.** Triggers, constraints and SQL functions enforce the core
rules: tenancy, subscription access, releases, completions, submissions and the delivery cap. TS
checks can race with concurrent writes, and a new caller can skip them. App checks exist to give
friendlier errors and must agree with the trigger. The trigger for each rule is listed in the
[rule catalog](../entitlements.md#rule-catalog).

**"Expired" is derived, never stored.** Subscription status comes from inclusive dates compared
with `business_today()`, which is a SQL function hard-coded to `Asia/Kolkata`. A renewal restores
access with no status update, and no job flips flags. All "today" logic uses the database date,
never the server clock.

**Every FK is `ON DELETE RESTRICT`.** Delete is only for records with no history. Anything that
has been used is set `INACTIVE` or `ARCHIVED` instead, and a delete returns `409 RESOURCE_IN_USE`
or `USER_HAS_HISTORY`. Only `purge_school()` removes history.

## Tenancy and access

**School scope comes from the actor, inside the query.** A school id in a request is never trusted.
`src/access/` builds one Prisma `where` fragment per rule, used for both the list and the lookup.
Foreign and missing records both return 404, so callers cannot probe for existence. Details:
[Access & scope](../access.md).

**Three separate checks.** Permission (role → action), scope (actor → record) and entitlement
(record state, whoever asks) each have one home. Entitlement takes no actor, so the same rule can
run in locked transactions and raw SQL. See [Request checks](./request-checks.md).

**Cookie session with a live lookup.** The session is an HS256 JWT in an httpOnly cookie. Each
request reloads the user and school from PostgreSQL. Deactivation takes effect on the next request
without a session table. Logout cannot revoke a copied token; it stays valid until it expires or
the password changes.

**Enrollment grants learning access, not class section.** A student's class can change without
any effect on what they can open. Creating a student never enrolls them.

## Content

**Curriculum and assets are central, and only Admin authors them.** They have no `school_id`.
Schools reach content through Subscription → Delivery → Lesson release. Teachers manage releases,
enrollments, assignments and grading for their deliveries, but cannot edit content.

**A released lesson stays released.** A lesson can be newly released only while it, its module and
its course are ACTIVE and its audience is STUDENT. Archiving a lesson after release does not take
it from students; only un-releasing does. Completions are never deleted by un-release; they just
stop counting. See [Entitlements](../entitlements.md#released-lesson-accessibility).

**No content version history.** Saving lesson content replaces the whole tree, guarded by an
optimistic `version`. Replacing an asset file keeps the old READY file serving until the new one is
READY, then the old one is deleted.

**Video is HLS behind CloudFront signed cookies.** Each video is transcoded by MediaConvert (480p
and 720p). The browser then gets cookies scoped to that file's `hls/` path. The original upload is
never reachable through CloudFront. Images, PDFs and submission files use short-lived presigned S3
URLs. A cookie cannot be revoked early, so its TTL stays short (2 h).

**Teachers see template answer keys.** This is a client decision. Students never receive
the correct option. Multiple-choice results open after the due date, so students cannot share confirmed
answers early. Resubmitting after that is allowed when the teacher leaves resubmission on.

## Operations

**School purge is a database function.** `purge_school()` (SECURITY DEFINER) deletes all of an
inactive school's data in one transaction. It refuses while any subscription is unexpired, and the
API asks for the exact school code. S3 objects are queued for later deletion, not deleted inline.
The only undo is a database restore. See the [purge runbook](../operations/runbooks/school-purge.md).

**S3 deletes go through a queue.** DB rows and S3 objects cannot share a transaction. Triggers and
services queue keys in `storage_cleanup_queue`, and a job deletes them at least 75 minutes later.
A failed write leaves only an object to clean up, never a row that points at nothing. See
[Storage](../storage.md#cleanup-queue).

**Background jobs and rate limits run in-process.** Every API task runs the jobs. Each job is
idempotent, so tasks need no coordination. Throttle counters are in memory with no Redis, so limits
are per task. This fits the scale of 2-30 schools.

**Audit entries are written after the change, not with it.** A rare crash can lose an entry, but a
failed entry never undoes or blocks an admin's work. Entries are kept for at least 2 years and removed
only by a script run by hand. See [Audit log](../audit-logs.md).

**Client ids, not an idempotency table.** Create routes that must not duplicate accept an optional
client-generated primary key. See [Retry safety](../api/retry-safety.md).

## Out of scope

- PPTX assets and lesson blocks. The enum values remain, but asset uploads are rejected (decided with
  the client). Students can submit PPTX files; teachers download them, with no in-browser viewer.
- Content version history. Partial reorder, and moving lessons between modules.
- A School Admin role. Subscriptions are per school per course.
