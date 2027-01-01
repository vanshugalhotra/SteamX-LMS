# Curriculum

Global courses, modules and lessons, authored only by Admin (`curriculum.read`, `curriculum.write`,
plus `PLATFORM_STAFF`; school roles get `403` even when granted the permission). Code:
`apps/backend/src/curriculum/`. Curriculum has no `school_id`. Schools reach it through
subscription, delivery and lesson release ([Entitlements](./entitlements.md)). The block tree inside
a lesson is covered in [Lesson content](./architecture/lesson-content.md).

Module and lesson lists return every row, with no pagination. This is an exception to the
paginate-every-list rule.

## Hierarchy

- A module belongs to one course and a lesson to one module. Both `course_id` columns are immutable
  (trigger). A lesson's `course_id` is copied from its module, and the composite FK
  `(module_id, course_id)` keeps them consistent. There is no route to move a lesson, but it can be
  copied (below).
- Titles are trimmed, 1-200 characters, and nonblank (CHECK). PATCH edits only `title`, plus
  `description` and `thumbnailKey` on courses and `audience` on lessons. An empty PATCH returns `400 EMPTY_UPDATE`.
  A course description is trimmed (max 2000), and a blank one is stored as `null`.
- A course can have a ready-made thumbnail. Write it as `thumbnailKey` (allowed names:
  `COURSE_THUMBNAIL_KEYS`; `null` clears it). The database stores plain text, so a new name needs no
  migration. Responses that show a course as a card or page header return `{ key }`, as `thumbnail`
  on a course object and `courseThumbnail` beside `courseTitle`.
- While a `PUBLISHED` assignment is anchored to a lesson, its audience cannot change to
  `TEACHER_ONLY` (`409 LESSON_ANCHORS_PUBLISHED_ASSIGNMENT`). Unpublish the assignment first. The
  trigger `trg_lessons_keep_published_anchor_student` enforces this, together with
  `trg_assignments_require_student_anchor` on publish. The publish trigger locks the lesson row, so
  a publish and an audience change running at the same time cannot both succeed.
- Lesson `audience` defaults to `TEACHER_ONLY`. Only `STUDENT` lessons can be released or served to
  students (see [Entitlements](./entitlements.md#released-lesson-accessibility)).

## Status

- New content is `DRAFT`. Allowed transitions: `DRAFT -> ACTIVE | ARCHIVED`, `ACTIVE <-> ARCHIVED`.
  Nothing returns to `DRAFT` (trigger). A forbidden change returns `409 INVALID_STATUS_TRANSITION`.
- A module needs an `ACTIVE` course to become `ACTIVE`, and a lesson needs an `ACTIVE` module. The
  trigger locks the parent row, so a concurrent archive cannot slip through. The error is
  `409 PARENT_NOT_ACTIVE`.
- Archiving a course archives its `ACTIVE` modules, and archiving a module archives its `ACTIVE`
  lessons (AFTER triggers). Drafts stay drafts. Reactivating a parent does not restore its children.
  Existing deliveries and releases are not changed.
- The same status as the current one returns `200` with no write. The write is compare-and-set, so
  a concurrent change gets the latest state or a `409`, never a silent overwrite. The shared flow is
  `changeContentStatus` in `content-status.ts`.

## Ordering

- Positions are unique per parent (`UNIQUE (course_id, position)`, `(module_id, position)`) and
  `>= 1`. Gaps are allowed.
- Create appends after the highest position while holding a `FOR UPDATE` lock on the parent row.
- Reorder takes the exact complete set of child IDs. Otherwise it returns `400 INVALID_ORDER`. Under
  the same parent lock, rows are moved out of range (`PARK_OFFSET`), then renumbered `1..n` in one
  transaction.

## Copy a lesson

`POST /lessons/:id/copy` with `{ moduleId }` adds a copy at the end of any module, in the same course
or another one. The lesson and its blocks are written in one transaction, so a failure leaves nothing.

- The copy is a `DRAFT` with the same title, audience and blocks. Blocks get new IDs. Later edits to
  one lesson do not change the other.
- Assets are shared, not duplicated: replacing a file changes it in both lessons. Archived assets are
  copied too, because the source lesson still shows them.
- Assignments, templates, releases, taught marks and completions are not copied.
- A missing lesson or module returns `404`. An archived module is accepted, as in create; the admin
  page does not offer it.

## Delete

- Every child FK is `ON DELETE RESTRICT`. Delete returns `409 RESOURCE_IN_USE` while anything
  still references the row:
  - a course: modules, subscriptions, deliveries or templates
  - a module: lessons, assignments or templates
  - a lesson: blocks, releases, taught marks, completions, assignments or templates
- The message does not say which dependency blocked the delete.
- Deleting leaves a position gap and touches no S3 objects (assets are separate).

## Course outline

`GET /courses/:id/outline` returns every module and lesson in position order, with no status or
audience filter. Admin only: `releaseCount` covers all schools. Each lesson has two counts:

- `releaseCount`: `ACTIVE` deliveries where the lesson is released. It ignores subscription dates, so
  a delivery whose subscription expired still counts.
- `blockCount`: top-level blocks. A two-column block counts as one. `0` means the lesson is empty.

The admin page `/admin/courses/:id/published` shows what a school gets. It uses this outline and
`GET /assignment-templates?courseId=`, and filters in the browser:

- A published course shows only `ACTIVE` modules, lessons and templates.
- A draft course also shows drafts, and an archived course also shows archived content, with a
  warning on top.
- A template appears under its lesson, its module or the course. One linked to a lesson or module
  that is not shown is listed separately, because teachers can still copy it while it is `ACTIVE`.

It is the course as it is now, not a saved version. Students still see only released lessons.

## Course list

`GET /courses`: `q` matches the title; filter `status`; sort `title` (default), `created` or `updated`.
Each item also has `moduleCount`, `lessonCount`, `publishedLessonCount` and `archivedLessonCount`. The first
two count every status.
Shared rules for `q`, `sort` and `order` are in [Architecture](./architecture/architecture.md#list-queries).
