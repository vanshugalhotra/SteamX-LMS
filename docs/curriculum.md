# Curriculum

Global courses, modules and lessons, authored only by Admin (`curriculum.read`, `curriculum.write`,
plus `PLATFORM_STAFF`; school roles get `403` even when granted the permission). Code:
`apps/backend/src/curriculum/`. Curriculum has no `school_id`. Schools reach it through
subscription, delivery and lesson release ([Entitlements](./entitlements.md)). The block tree inside
a lesson is covered in [Lesson content](./architecture/lesson-content.md).

## Routes

| Resource | Routes                                                                                                                       |
| -------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Course   | `POST/GET /courses` (list is paginated), `GET/PATCH/DELETE /courses/:id`, `PATCH /courses/:id/status`                        |
| Outline  | `GET /courses/:id/outline`: full tree, no status or audience filter                                                          |
| Module   | `POST/GET /courses/:courseId/modules`, `PUT .../modules/order`, `GET/PATCH/DELETE /modules/:id`, `PATCH /modules/:id/status` |
| Lesson   | `POST/GET /modules/:moduleId/lessons`, `PUT .../lessons/order`, `GET/PATCH/DELETE /lessons/:id`, `PATCH /lessons/:id/status` |

Module and lesson lists currently return every row (no pagination).

## Hierarchy

- A module belongs to one course and a lesson to one module. Both `course_id` columns are immutable
  (trigger). A lesson's `course_id` is copied from its module, and the composite FK
  `(module_id, course_id)` keeps them consistent. There is no route to move a lesson.
- Titles are trimmed, 1-200 characters, and nonblank (CHECK). PATCH edits only `title`, plus
  `description` on courses and `audience` on lessons. An empty PATCH returns `400 EMPTY_UPDATE`.
  A course description is trimmed (max 2000), and a blank one is stored as `null`.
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

## Delete

- Every child FK is `ON DELETE RESTRICT`. Delete returns `409 RESOURCE_IN_USE` while anything
  still references the row:
  - a course: modules, subscriptions, deliveries or templates
  - a module: lessons, assignments or templates
  - a lesson: blocks, releases, completions, assignments or templates
- The message does not say which dependency blocked the delete.
- Deleting leaves a position gap and touches no S3 objects (assets are separate).

## Not supported

- Content version history. Saving lesson content overwrites it.
- Partial reorder and moving lessons between modules.
