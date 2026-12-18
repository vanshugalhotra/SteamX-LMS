# Learning

The student and teacher read side of a delivery: course list, outline, progress, lesson content,
lesson asset playback and lesson completion. Code is in `apps/backend/src/learning/`; student
assignments and submissions are covered in [Assignments](./assignments.md). Scope rules are in
[Access & scope](./access.md) and subscription rules in [Entitlements](./entitlements.md).

## Routes

| Route (`/learning/...`)                                       | Who              | Notes                                     |
| ------------------------------------------------------------- | ---------------- | ----------------------------------------- |
| `GET courses`                                                 | Student          | Paginated; includes `subscriptionActive`  |
| `GET deliveries/:id/outline`                                  | Student          | Released student lessons, `completed`     |
| `GET deliveries/:id/progress`                                 | Student          | Per-module counts plus assignment states  |
| `PUT deliveries/:id/lessons/:lessonId/completion`             | Student          | Idempotent; returns the first timestamp   |
| `GET deliveries/:id/lessons/:lessonId/content`                | Student, Teacher | `Cache-Control: private, no-store`        |
| `GET deliveries/:id/lessons/:lessonId/assets/:assetId/access` | Student, Teacher | Signed URL (or video cookies) + watermark |

Students hold `learning.read` and `lesson.complete`; teachers hold `learning.read` only. Admins get
403 on every route.

## Access check (`LearningAccessService`)

Runs in this order; each step answers before the next:

1. Role: STUDENT or SCHOOL_STAFF, else 403. `courses` and `outline` also reject teachers here.
2. Delivery: a student needs an ACTIVE enrollment in a delivery of their own school; a teacher needs
   an active delivery assignment (`DeliveryAccessService.load`). Otherwise 404.
3. Lesson (lesson routes): ACTIVE or ARCHIVED and in the delivery's course. Students also need
   audience STUDENT and a release in this delivery. Teachers see any audience without a release
   (preview). Otherwise 404.
4. Delivery usable: not ACTIVE is 404; no current subscription is 403 `SUBSCRIPTION_EXPIRED`.

`progress` checks the student role after step 4, so an assigned teacher gets 403 and other teachers
404 (the documented `STUDENT_READ_AFTER_DELIVERY_LOAD` deviation).

## Visible lessons and counts

`releasedStudentLessonFilter` (`entitlement/learning-visibility.ts`) defines a student-visible lesson: released,
audience STUDENT, and lesson, module and course ACTIVE or ARCHIVED. The course list, outline and
progress all use it, so their totals agree. Unreleasing a lesson hides it at once; its completion
rows stay but stop counting.

## Completion

`PUT .../completion` inserts once (`ON CONFLICT DO NOTHING`) and always returns the original
`completedAt`, so retries and parallel calls are safe. The `lesson_completions` trigger repeats the
enrollment, audience, release and course-access checks. If state changes between the app check and
the insert, a lost subscription returns 403 `SUBSCRIPTION_EXPIRED` and any other trigger rejection
404 `NOT_FOUND`. Delivery status is checked in the app only.

## Asset access

The asset must be referenced by a block of the authorized lesson, be ACTIVE or ARCHIVED, and have its
READY file (at most one per asset, DB unique index). Images and PDFs get a presigned URL; videos get
the HLS playlist URL plus three CloudFront cookies scoped to that file. The response carries viewer
data (name, SteamX ID, school, issue time) for the client watermark. URLs are never logged. TTLs are
in [Assets](./assets.md).
