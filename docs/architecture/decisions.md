# Decisions

This page records current design choices that affect implementation; check it before changing the
related schema or workflow.

## Identity and sessions

- **One account name:** Context: account creation, display, and ID generation use one name.
  Decision: store `name`, not first/last-name fields. Consequence: all three workflows use that
  same value.
- **Cookie session with live lookup:** Context: protected requests must use current account and
  school status. Decision: store a JWT cookie and reload the account from PostgreSQL per request.
  Consequence: deactivation applies on the next request without a session table.
- **No SteamX ID history:** Context: the schema has no history table. Decision: store only the
  current ID. Consequence: prior IDs are not queryable.

## Tenancy

- **Explicit school scope:** Context: platform-wide access must be deliberate. Decision: services
  pass scope into repository queries. Consequence: tenant filters are visible at the data access
  boundary.
- **Same 404 for foreign and missing resources:** Context: foreign resources are out of scope.
  Decision: scoped lookups use the same not-found response. Consequence: callers cannot distinguish
  a foreign ID from a missing one.
- **Record scope lives in one folder:** Context: teachers see only deliveries they are assigned
  to, not their whole school. Decision: every actor-vs-record rule lives in `src/access/`, and an
  e2e matrix checks every scoped route. Consequence: see [Access & scope](../access.md) before
  adding a route.
- **School is the tenant key:** Context: users and school-owned records belong to a school.
  Decision: class/section names are school-owned rows. Consequence: uniqueness is enforced within
  a school.

## Request checks

See [Request checks](./request-checks.md) for how these fit together.

- **Three layers:** Context: role, actor-vs-record and record-state rules were mixed in services.
  Decision: permission keys, `src/access/` and `src/entitlement/` each answer one question.
  Consequence: a new rule has one obvious home, and each layer has its own guard test.
- **Entitlement separate from access:** Context: "is this course or delivery usable now?" has the
  same answer whoever asks. Decision: entitlement takes no actor and imports neither `src/access/`
  nor auth. Consequence: the same rule runs inside locked transactions and raw SQL dashboards, and
  scope rules cannot leak into it.
- **DB triggers stay the backstop:** Context: TS checks can race with concurrent writes or be
  skipped by a new caller. Decision: triggers and constraints remain the final authority; TS checks
  only give friendlier errors and must agree with them. Consequence: the
  [rule catalog](../entitlements.md#rule-catalog) lists each rule's trigger, or "none" where TS is
  the only check.

## Deliveries and enrollment

- **Enrollment grants learning access:** Context: class-section membership can change. Decision:
  active enrollment, not current class, grants delivery membership. Consequence: a class change does
  not change enrollment access.
- **Labeled deliveries:** Context: a school/course/year may have multiple groups. Decision: require
  a label unique within school, course, and academic year. Consequence: the active-delivery cap
  counts labeled groups across years.

## Curriculum and assets

- **Content status:** Context: content statuses are DRAFT, ACTIVE, and ARCHIVED. Decision: no
  transition returns to DRAFT; archiving a parent archives active descendants, not drafts.
  Consequence: restoring a parent does not restore its archived children.
- **Ordering:** Context: sibling positions are unique. Decision: reorder calls supply the complete
  child ID set. Consequence: partial reorder requests are rejected.
- **Lesson content saves:** Context: content is a versioned block tree. Decision: save the full tree
  in one transaction. Consequence: changed stale versions fail, while normalized no-op retries do
  not increment the version.
- **Block identity:** Context: blocks are client-identified. Decision: UUID block IDs belong to one
  lesson. Consequence: reusing another lesson's ID fails.
- **Asset replacement:** Context: an asset may have a READY file while a new upload is processing.
  Decision: keep the previous READY file until replacement succeeds. Consequence: failed
  replacement leaves the prior file in service, and removed prefixes are queued for cleanup.
- **File processing:** Context: only video needs transcoding. Decision: images and PDFs pass
  through; each uploaded video starts an AWS MediaConvert HLS job, and a scheduler polls job status.
  Consequence: a video file becomes READY only when its HLS output exists, and playback uses the
  stored `playbackKey` (`.../hls/index.m3u8`), not the original upload.
- **Protected media:** Use signed cookies and a viewer-request HLS allowlist; INFRA-13 signs the
  staging-verified `/media/<assetId>/<fileId>/hls/*` resource.

For enforced details, see [database constraints](./database.md), [access & scope](../access.md),
[auth & tenancy](../auth-tenancy.md), and [lesson content](./lesson-content.md).
