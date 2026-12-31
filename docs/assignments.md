# Assignments

Assignments are global curriculum templates copied into school deliveries, where teachers manage
them and students submit work. Code: `apps/backend/src/assignments/` and `src/grading/`. Teacher progress reads: [Progress](./progress.md).

## Template lifecycle

Templates belong to a course and are shared across schools. Platform admins manage them. Teachers
may list and read ACTIVE templates of courses they teach (see [Access & scope](./access.md)). A template
starts as `DRAFT`; it can be activated after its blueprint is complete, then archived and reactivated.
An archived template cannot be edited. A template with delivery copies cannot be deleted. A status
change fails with 409 if the template was saved while the request ran, so activation never skips a
blueprint edit.

Blueprints support `SINGLE_CHOICE`, `TEXT`, and `FILE_UPLOAD` items. Multiple-choice assignments
contain only multiple-choice items and cannot have a rubric. A rubric has four categories. Drafts
may be incomplete; activation and assignment publishing require a complete blueprint. A file-upload
item lists each allowed file type at most once. Questions and options may contain code or tags; clients show
them as text, never as HTML.

## Delivery assignment lifecycle

Teachers manage assignments only in deliveries to which they are actively assigned. New assignments
and template copies start as `DRAFT`. Publishing makes an assignment visible; unpublishing hides it
without changing its original publish time.

Publishing requires an active delivery, a current course subscription, a due date, a valid blueprint,
and a student-facing lesson if the assignment is lesson-anchored (also a DB trigger; the lesson then
stays `STUDENT` while published, see [Curriculum](./curriculum.md#hierarchy)). The due date and blueprint are
checked again on the locked row, so an edit saved while a publish waits is validated too (409, never
a partly checked publish). A template copy must use an active
template from the delivery's course. It cannot be copied twice into the same delivery.

Title, description, due date, and resubmission setting can be changed in any status. A published
assignment must keep a due date; clearing `dueAt` is rejected. Items and options are editable only
while the assignment is not published and has no submissions. Template-copy items stay locked; their
rubric text can change only while unlocked.

Students see only `PUBLISHED` assignments in an active delivery where they are enrolled and the
school has current course access. Lesson-anchored assignments also need an active or archived
`STUDENT` lesson released to that delivery; module-anchored ones need at least one such lesson in
that module. `DRAFT` and `UNPUBLISHED` assignments are hidden.

Only assignments with no submissions can be deleted. Unpublishing a `DRAFT` is rejected;
repeated unpublishing of an `UNPUBLISHED` assignment is idempotent.

## Submissions and late work

There is one submission row per student and assignment. A repeated identical submission is a no-op.
Changed answers or files are accepted only when resubmission is enabled. A resubmission replaces the
full answer and file set, clears any teacher grade, and auto-grades multiple-choice work again.

Late work is accepted. At submission time, the due date is saved with the submission. Work is late
when its `submittedAt` is later than that saved due date. A missing due date is not late. For work
not yet submitted, `isLate` predicts whether submitting now would be late.

Written answers are stored as typed, apart from spaces at the start and end, so students can hand in code such
as `#include <Servo.h>`. Show them as text, never as HTML.

## Grading

The assignment content determines the grading mode:

- **Multiple choice:** correct answers divided by total questions, rounded to two decimal places.
  The resulting percentage maps to a grade level.
- **Rubric:** each category receives a grade-level code. The system averages the percentage midpoint
  for those levels, rounds once to two decimals, then maps the result to a grade level.
- **Overall:** non-rubric assignments that are not all multiple choice use one overall level; its
  midpoint is the stored percentage.

The shared grade scale uses lower-bound thresholds, so a percentage always maps to one level from
0 to 100. Teachers can regrade; the latest grade replaces the previous one. Multiple-choice work is
auto-graded and cannot be manually graded.

Student grade summaries average graded assignments equally. Ungraded work is excluded; no graded
work produces a null average.

## File submissions

Students initialize an upload for a published, visible `FILE_UPLOAD` item. PDF, image and PPTX
files are supported, limited to the types the item allows. The server checks the item rules and applies its
25 MiB maximum. Upload URLs are short-lived and pending uploads expire.

When the student submits, the server checks that each pending key belongs to that student, assignment,
and school, then verifies the stored file type, size, and supported file signature (PDF, image or
ZIP magic bytes; a PPTX is a ZIP, so its filename must also end in `.pptx`). It copies accepted objects to final private storage and saves submission, answer, and file
records together. Failed writes queue copied objects for cleanup. Resubmission replaces the old files
and queues their exact storage keys.

Students and assigned teachers download files through separate authorized routes. The routes return
short-lived URLs; submission metadata does not expose storage keys or permanent URLs. Key layout,
the pending/final tag lifecycle and cleanup timing are in [Storage](./storage.md).

## Answer privacy

Template blueprints and option answer keys are never returned to students. Teachers see them on
`GET /assignment-templates/:id` for templates they can see, and on every assignment of their deliveries,
including template copies (deliberate, client decision). Student-facing
option objects never include `isCorrect`, and no response reveals another student's answers, files, or grades.

Teacher grades show as soon as they are saved. Multiple-choice results (score and right/wrong marks) open
after the due date, whatever the resubmission setting (`mcqResultsOpen` in `entitlement/learning-visibility.ts`).
Until then the submission shows `GRADED` with `grade: null`, and grade lists and averages leave it out. A
first submission after the due date shows its result at once. A wrong answer is only marked wrong; the
correct option is not shown. With resubmission on, students can still change answers after seeing the
results; that is the teacher's choice, and the new submission is marked late.

## Lists

- `GET /assignment-templates`: `q` matches the title; filters `courseId`, `moduleId`, `lessonId`,
  `status`; sort `updated` (default), `title` or `created`. `moduleId` also matches templates of the
  module's lessons. Admins also get `deliveryCount` (existing copies) here and on the detail; teachers
  do not, because it covers all schools.
- `GET /deliveries/:id/assignments`: `q` matches the title; filters `status`, `moduleId`, `lessonId`,
  `needsGrading=true` (a SUBMITTED submission from an active student); sort `updated` (default), `due` (no due
  date last), `title` or `created`. Items and the detail also return:
  - `submittedCount` and `gradedCount`: actively enrolled students only, like the grading list. To grade is
    the difference. `submissionCount` also has removed students, because any submission locks content.
  - `anchorReleased`: students can open the linked lesson, or at least one lesson of the linked module.
    True without a link, and independent of the status.
  - `sourceTemplateId`: the copied template, or null.
- `GET /deliveries/:id/assignments/:assignmentId/submissions`: `q` matches student name or SteamX ID;
  filters `state`, `classSectionId`; sort `name` (default), `submitted` or `grade` (missing values last).
- `GET /learning/deliveries/:id/assignments`: `q` matches the assignment title only, never item text;
  fixed order by due date.

Shared rules for `q`, `sort` and `order` are in [Architecture](./architecture/architecture.md#list-queries).
