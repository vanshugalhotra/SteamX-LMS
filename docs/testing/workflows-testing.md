# Workflow testing

This guide covers multi-request workflows implemented by the current backend. Start with the
scenario you need; API field requirements and individual endpoint cases are in Swagger at
`/api/docs` and the [API testing checklist](./api-testing.md).

## Test data setup

1. Use a dedicated local PostgreSQL database. Never point reset commands at shared or production data.
2. Copy `apps/backend/.env.example` to `apps/backend/.env` and set `DATABASE_URL`, a strong
   `AUTH_JWT_SECRET`, and an allowed local frontend Origin in `CORS_ORIGINS`.
3. Install packages and generate Prisma client if needed:
   `pnpm install`, then `pnpm --filter @steamx/backend prisma:generate`.
4. Apply committed schema/reference data with `pnpm --filter @steamx/backend migrate:deploy`.
   The reference migration creates `admin`, `teacher`, and `student` roles; current permissions
   include the configured admin grants; teacher also receives `assignment.manage`, `delivery.read`,
   `enrollment.manage`, `release.manage`, and `submission.grade`; students receive `learning.read`,
   `lesson.complete`, and `submission.submit`. There is no Prisma seed
   script and no default admin account.
5. Set `ADMIN_STEAMX_ID` and `ADMIN_PASSWORD` in `apps/backend/.env`, then run
   `pnpm --filter @steamx/backend admin:create`. This creates the first admin and sets
   `mustChangePassword`.
6. For an empty local database, `pnpm --filter @steamx/backend exec prisma migrate reset` drops and
   recreates the schema and reapplies migrations. It does not seed an admin; run `admin:create`
   afterward. Confirm `DATABASE_URL` first.
7. Start the backend with `pnpm --filter @steamx/backend start:dev`. Use the allowed Origin on every
   POST, PATCH, and DELETE request.
8. To test school-staff route scope, add the needed permission to the `teacher` role in the isolated
   test database before backend startup, then restart the app. The app caches permissions at startup.
   The reference migration defines the default grants for each role; test-only grants should not be
   added to production data.
9. Create at least two schools and one section in each. Create teachers and students in both schools
   through the user APIs. New users have `mustChangePassword`; create a separate password-ready
   admin or complete its forced password change before normal testing.

## Asset library

**Preconditions:** Admin session with `asset.read` and `asset.write`; test storage available.

- **Upload and access:** Create an asset, upload to the returned URL, complete it, and confirm `READY` through file state, detail, and library. Request access and verify the short-lived no-store URL. Repeat completion; it remains READY.
- **Failure and retry:** Complete before upload and expect retryable `409 UPLOAD_NOT_COMPLETE`. Verify invalid stored bytes become FAILED with a stable code. Start a new attempt and confirm it can complete and appear in the library.
- **Replacement:** Keep the old READY file serving while a replacement is UPLOADING. Successful completion swaps files and queues the old prefix; failed completion preserves the old file. UPLOADED/PROCESSING work blocks another replacement; older UPLOADING attempts are superseded.
- **Manage:** Rename and verify the trimmed title. Archive and verify default-list hiding while detail/access remain available; unarchive and confirm the default listing returns.
- **Delete and cleanup:** Delete an unused asset and verify file rows are removed and prefixes queued. A lesson-block reference returns `409 RESOURCE_IN_USE`; after saving lesson content without that reference, deletion succeeds. Backdate stale files and queued prefixes in the isolated database, run cleanup, and verify abandoned rows and objects are removed while READY objects remain.
- **Object cleanup:** In an isolated test database, queue an individual object key, age it past the upload grace period, and verify cleanup removes only that object. Failed deletions remain queued for retry.
- **Assignment file submission:** As a student, initialize one PDF FILE_UPLOAD item, upload with the returned PUT URL and headers, submit the pending key, and download it through the student route. Verify own-file metadata only, then use a teacher assigned to the delivery to download it. For the browser-to-S3 staging check, run `pnpm --dir apps/backend asset:access:smoke --port 5173` and use the Assignment file submission section; it needs a student and a published PDF FILE_UPLOAD assignment. The local backend must allow `http://localhost:5173` in `CORS_ORIGINS` and use a non-production test environment. The staging uploads bucket allows this local origin.
- For real browser uploads and access, use the asset smoke tests: `pnpm --dir apps/backend storage:smoke --port 5173` and `pnpm --dir apps/backend asset:access:smoke --port 5173`.

## First admin login and password change

**Goal:** Confirm first-admin provisioning, forced password update, and session replacement.

**Preconditions:** Migrations applied; no platform admin exists; `ADMIN_STEAMX_ID`,
`ADMIN_PASSWORD`, and allowed Origin configured.

1. Run `pnpm --filter @steamx/backend admin:create`.
2. Call `POST /api/v1/auth/login` with the configured admin credentials.
3. Expect login to succeed and mark password change as required.
4. Call `GET /api/v1/auth/me` with the new cookie; expect it to work.
5. Call any protected non-password-change route; expect `403 PASSWORD_CHANGE_REQUIRED`.
6. Call `POST /api/v1/auth/change-password` with the current and a valid new password.
7. Expect success and a refreshed cookie.
8. Call the protected route with the new cookie; expect normal permission checks to apply.
9. After the token timestamp has advanced past the previous whole second, replay the old cookie;
   expect `401 UNAUTHORIZED`.
10. Call `POST /api/v1/auth/logout` with the new cookie; expect `204` and a cleared browser cookie.

## Admin creates schools, teacher, and student accounts

**Goal:** Create the school structure and verify new-user first-login behavior.

**Preconditions:** A usable admin session; admin has default school and user permissions.

1. As admin, call `POST /api/v1/schools` twice to create School A and School B.
2. Call `POST /api/v1/class-sections` for each school. Omit `sectionName` once and confirm it is
   returned as `All`.
3. Call `POST /api/v1/users/teachers` to create one teacher in each school.
4. Call `POST /api/v1/users/students` to create one student in each school, using a section from
   that student's school.
5. Expect each account to have a generated school-prefixed ID and require a password change.
6. Log in as each teacher with the temporary password; expect login success and forced-change state.
7. Log in as each student with the temporary password; expect login success and forced-change state.
8. As each account, call `POST /api/v1/auth/change-password`; expect success and a fresh cookie.
9. As each account, call `GET /api/v1/auth/me`; expect forced-change state cleared.
10. As each account, call a permission-protected admin route; expect `403` unless a grant was
    explicitly added before backend startup.
11. As admin, deactivate School A. Its teacher and student should fail login and their next
    authenticated request should return `401`; their stored user status remains unchanged.
12. Reactivate School A; active accounts can authenticate again.

## School and class-section constraints

**Goal:** Verify immutable school identity, scoped class-section operations, and delete protection.

**Preconditions:** Admin session; two schools and one unused section in School A; one section in
School B and a student profile assigned to School A's section.

1. As admin, update a school's name or contact details with `PATCH /api/v1/schools/:id`; expect
   success. Send `code` in the patch; expect validation failure because the API does not allow code
   changes.
2. Create the same class/section name pair twice in one school with different casing; expect the
   second request to conflict. Create that pair in the other school; expect success.
3. As a teacher with `classsection.read`, list sections with no school filter; expect only their
   school. Request the other school's ID; expect the same `404` as for a missing ID.
4. As admin, try deleting a section referenced by a student profile; expect `409 RESOURCE_IN_USE`.
   Delete an unused section; expect `204`.

## Password reset and revocation

**Goal:** Verify admin reset invalidates the user's earlier session and forces a new password change.

**Preconditions:** Admin and school-user accounts with valid sessions. Ensure reset and password
change occur in different whole seconds when checking old-token revocation.

1. Log in as the target and save its cookie.
2. As admin, call `POST /api/v1/users/:id/reset-password` for the target.
3. Expect `204`.
4. Replay the target's old cookie after the next whole second; expect `401 UNAUTHORIZED`.
5. Log in with the reset password; expect success with forced-change state.
6. Try the old password; expect `401 UNAUTHORIZED`.
7. Try a protected normal route with the reset login cookie; expect `403 PASSWORD_CHANGE_REQUIRED`.
8. Call `POST /api/v1/auth/change-password`; expect a fresh cookie and normal access afterward.
9. Attempt reset as teacher or student with default grants; expect `403 FORBIDDEN`.
10. Even if a teacher is given `user.password.reset`, attempt to reset another account; current
    self-only user visibility returns `404`. Attempt self-reset; expect `400 CANNOT_RESET_OWN_PASSWORD`.

## User profile and status lifecycle

**Goal:** Verify supported profile changes, no-op status updates, deactivation, and reactivation.

**Preconditions:** Admin session; one teacher, one student, and valid user sessions.

1. As admin, call `PATCH /api/v1/users/:id` for the teacher and update valid teacher fields.
2. Expect trimmed name/assignment values and lowercase email in the returned profile.
3. Call the same route with a student-only field on the teacher; expect `400 FIELD_NOT_APPLICABLE`.
4. Call the same route with a teacher-only field on the student; expect `400 FIELD_NOT_APPLICABLE`.
5. Call `PATCH /api/v1/users/:id/status` to deactivate the teacher.
6. Immediately call `GET /api/v1/auth/me` with the teacher's old cookie; expect `401 UNAUTHORIZED`.
7. Try login as the inactive teacher; expect `401 UNAUTHORIZED`.
8. As admin, reactivate the teacher; expect `200`.
9. Retry the old cookie if still unexpired and not password-revoked; expect access to work again.
10. Repeat the status update with the same value; expect `200`.
11. As admin, attempt to deactivate own account; expect `400 CANNOT_DEACTIVATE_SELF`.
12. Attempt to manage a platform-staff target; expect `400 USER_NOT_MANAGEABLE`.

## Student promotion

**Goal:** Confirm class changes do not affect enrollments or learning access.

**Preconditions:** Admin session; student in School A; one section in each of Schools A and B.

1. As admin, call `PATCH /api/v1/users/:id` for the student and select another School A section.
2. Expect `200` and the student's current profile section to change.
3. Call the same route with School B's section ID.
4. Expect `404 NOT_FOUND` and the student's section to remain unchanged.
5. Select the student's current section again; expect a successful no-op response.
6. Enroll the student in an ACTIVE delivery and record its enrollment ID.
7. Change the student's section. Expect the enrollment to remain ACTIVE with the same ID and
   unchanged ending fields.
8. Confirm the student still sees the delivery in `GET /api/v1/learning/courses`; the enrollment
   list shows the student's new CURRENT section as informational data.

## SteamX ID generation and rename

**Goal:** Check name parsing, uniqueness retry, validation, and old-ID login behavior.

**Preconditions:** Admin session; active school with known code; create users in an isolated database.

1. As admin, call `POST /api/v1/users/teachers` using a short name; expect a generated ID with
   school code, at least four name-part letters, and three digits.
2. Repeat with a one-token name; expect up to eight letters from that token.
3. Repeat with a leading honorific and a multi-part name; expect the leading honorific to be dropped
   and the first name/last initial to be used.
4. Repeat with a non-Latin name; expect non-A–Z characters to be removed and random filler letters
   to supply the minimum name-part length when necessary.
5. To force a collision, use the existing E2E collision test setup or reserve the first candidate
   in an isolated test database; expect the service to retry another candidate.
6. Force three candidate collisions; expect `409 STEAMX_ID_UNAVAILABLE`.
7. As admin, call `PATCH /api/v1/users/:id/steamx-id` with an available ID matching the target
   school's prefix and format; expect `200`.
8. Call `POST /api/v1/auth/login` with the old ID; expect `401`. Log in with the new ID; expect
   success.
9. Try a wrong school prefix or malformed name/digit part; expect `400 INVALID_STEAMX_ID`.
10. Try an ID already used by another user; expect `409 STEAMX_ID_TAKEN`.
11. Try renaming platform staff; expect `400 STEAMX_ID_NOT_RENAMABLE`.
12. Reuse a cookie issued before rename; the token identifies the immutable user UUID, so verify it
    remains valid unless another revocation condition applies.

## Two-school isolation walkthrough

**Goal:** Show the distinction between permission denial and resource scope denial.

**Preconditions:** Two active schools, sections, teachers, and students. Admin session. Before
starting the backend, grant teacher the read permissions needed to reach school and class-section
routes; restart so the cached permission map includes them. User list/detail still applies its
self-only visibility rule.

1. As admin, call `GET /api/v1/schools/:id` for both schools; expect `200`.
2. As School A teacher with `school.read`, call the same route for School A; expect `200`.
3. As School A teacher, request School B ID; expect `404 NOT_FOUND`.
4. As School A teacher, call `GET /api/v1/class-sections` without a school filter; expect only
   School A sections.
5. As School A teacher, supply School B's `schoolId`; expect `404 NOT_FOUND`.
6. As School A teacher, request a School B section ID; expect `404 NOT_FOUND`.
7. Compare the foreign section response with a random missing section ID; expect same status/code/
   message, apart from per-request ID.
8. Repeat steps 2–7 as School B teacher, using a School A ID as the foreign resource.
9. As either teacher, call a user list/detail route with a temporary `user.read` grant; expect only
   that teacher's own user record. A different user, even in the same school, is currently invisible.
10. As admin, call `GET /api/v1/users` without `schoolId`; expect platform-wide records.
11. As admin, call it with School A `schoolId`; expect only School A user records.

## Permission matrix walkthrough

**Goal:** Confirm the default policy for all three seeded roles.

**Preconditions:** Admin, teacher, and student have active accounts and sessions. Use default
migration grants unless explicitly checking custom test grants.

1. As each role, call `POST /api/v1/auth/login`; expect success with valid credentials.
2. As each role, call `GET /api/v1/auth/me` and `POST /api/v1/auth/logout`; expect authentication-only access.
3. As each role, call `POST /api/v1/auth/change-password`; expect access for the account owner.
4. As admin, call each school, class-section, and user management/read route with valid input;
   expect access subject to validation, scope, and state rules.
5. As teacher, call school create/manage, class-section, and user routes with default grants;
   expect `403 FORBIDDEN`.
6. As student, call the same permission-protected routes; expect `403 FORBIDDEN`.
7. As teacher/student, call `POST /api/v1/users/:id/reset-password`; expect `403 FORBIDDEN`.
8. As teacher with a custom `school.read` grant configured before startup, read only their school;
   requests for another school still return `404`.
9. As teacher with custom class-section read/manage grants, verify own-school reads/writes and
   foreign-ID `404` behavior.
10. Restart backend after grant changes; without restart, the in-memory permission map remains stale.

## User-list pagination and filters

**Goal:** Check search, filters, ordering, page boundaries, and private-field omission.

**Preconditions:** Admin session and enough users in at least two schools, with varied role, status,
email, names, and creation times.

1. Call `GET /api/v1/users` with no paging parameters; expect page 1, limit 20.
2. Add `role`, `status`, `schoolId`, and `q` one at a time; verify each filter independently.
3. Combine filters; expect only users matching every supplied filter.
4. Search partial values in name, SteamX ID, and email with different casing; expect matching rows.
5. Request multiple pages with a small limit; expect stable order by newest creation time, then ID.
6. Request the page after the last result; expect empty items and unchanged total.
7. Request an unmatched search; expect total zero and empty items.
8. Request limit above 100 or page above 100000; expect `400 VALIDATION_ERROR`.
9. Inspect every result; expect no password hash.
10. As a school user with `user.read`, expect their list to contain only themselves, even if the
    search/filter would match another user.

## Failure and recovery

**Goal:** Confirm retry safety and that invalid requests do not partially create records.

**Preconditions:** Admin session; disposable database; unique test names/codes.

1. Call `POST /api/v1/schools` with a duplicate code; expect `409 SCHOOL_CODE_EXISTS`.
2. Correct the code and retry; expect `201`.
3. Call `POST /api/v1/class-sections` with a duplicate class/section pair in the same school;
   expect `409 CLASS_SECTION_EXISTS`.
4. Correct one name and retry; expect `201`.
5. Call `POST /api/v1/users/teachers` with an email already in use; expect `409 CONFLICT`.
6. Correct the email and retry; expect `201`.
7. Call a create route with an invalid field, then correct the field and retry; expect the invalid
   request to leave no partial account/profile/school/section.
8. Retry a successful user-create operation without a stable unique value; expect a new account may
   be created. The API has no idempotency-key support.
9. Trigger a teacher-profile insert failure in a test environment; expect the entire user/profile
   transaction to roll back.
10. For status/ID/password changes, check that failed validation or foreign-school references leave
    the prior database state unchanged.

## Additional implemented invariants

- Deactivating a school rejects its users' login and existing sessions; reactivating the school
  restores access unless the user has another invalidation condition.
- An inactive user cannot log in and loses access on the next protected request.
- A password reset invalidates earlier sessions and sets forced password change.
- A foreign resource ID and a missing ID return `404 NOT_FOUND` where a permitted caller is scoped.
- Database checks and triggers reject invalid formats, missing required profiles, and immutable
  identity changes even when application validation is bypassed.
- `GET /health/live` does not query the database; `GET /health/ready` returns `503` when its
  database check fails.

## Subscription expiry and renewal

**Goal:** Verify subscription-gated delivery setup, enrollment, and lesson release through expiry
and renewal.

**Preconditions:** Platform staff with `subscription.manage`; admin with `delivery.manage`,
`enrollment.manage`, and `release.manage`; teacher with `assignment.manage`; active school and course; active students;
active module with at least one ACTIVE STUDENT-audience lesson. Use an isolated test database.

1. As platform staff, grant the school/course a current subscription with `POST /api/v1/subscriptions`.
2. As admin, create an ACTIVE delivery with a required label using `POST /api/v1/deliveries`.
3. Assign a same-school active teacher with `POST /api/v1/deliveries/:id/teachers`.
4. Enroll active students from any class in one request with
   `POST /api/v1/deliveries/:id/enrollments` (up to 500 student IDs).
5. Release an eligible lesson with `PUT /api/v1/deliveries/:id/releases/lessons/:lessonId` or
   release its module with `POST /api/v1/deliveries/:id/releases/modules/:moduleId`.
6. End the subscription yesterday in the isolated database, or set its end date to yesterday
   through the subscription API. Use the database `business_today()` date.
7. Attempt delivery creation/reactivation, explicit enrollment, and lesson/module release.
   Expect `403 SUBSCRIPTION_EXPIRED`, including for platform admin. Delivery, enrollment, and
   release and assignment reads remain available; assignment writes return `403 SUBSCRIPTION_EXPIRED`.
8. Renew the expired term with `POST /api/v1/subscriptions/:id/renew`; expect a new subscription
   row. Retry a gated operation and expect access to be restored.

See the [API checklist](./api-testing.md#subscriptions) for the individual route contracts and
covered cases.

## Student learning session

**Goal:** Verify a student can move through an enrolled course and that progress reflects completion.

**Preconditions:** Active course subscription, ACTIVE delivery, active student with an ACTIVE
enrollment, released ACTIVE STUDENT lesson with a READY asset referenced in its content.

1. As the student, call `GET /api/v1/learning/courses`; confirm the delivery appears with
   `subscriptionActive: true` and its eligible lesson counts.
2. Read `GET /api/v1/learning/deliveries/:id/outline`; confirm the released lesson appears.
3. Read `GET /api/v1/learning/deliveries/:id/lessons/:lessonId/content`; confirm its blocks and
   safe asset summary.
4. Request the referenced asset through
   `GET /api/v1/learning/deliveries/:id/lessons/:lessonId/assets/:assetId/access`; confirm a
   temporary URL with an expiry.
5. Mark the lesson complete with
   `PUT /api/v1/learning/deliveries/:id/lessons/:lessonId/completion`; reread progress and the
   course list. Their counts must match, with completed lessons no greater than total lessons.

## Teacher progress review

**Goal:** Verify a delivery teacher can review enrolled students' learning and assignment progress
without exposing student-only or grading-detail data.

**Preconditions:** Current subscription, ACTIVE delivery, active teacher assignment, ACTIVE
students with at least one active enrollment, released student-facing lessons, and PUBLISHED
assignments with a mix of unsubmitted, submitted, and graded work.

1. As the assigned teacher, request
   `GET /api/v1/deliveries/:id/progress/students`; verify only ACTIVE enrollments appear by
   default, in student-name order, with aggregate counts and the equal-weight grade average.
2. Compare lesson counts and assignment state counts for one student with
   `GET /api/v1/learning/deliveries/:id/progress`; values must agree for the same published,
   student-visible data.
3. Request
   `GET /api/v1/deliveries/:id/progress/students/:studentId`; confirm released lessons,
   completion timestamps, published assignment status and late/overdue states, and grade levels.
   Verify there are no answers, feedback, password/guardian fields, or storage keys.
4. Filter `status=REMOVED`; confirm removed enrollments appear only when requested. Test empty
   completion/grade sets, a resubmitted assignment, and an unpublished assignment.
5. Try another delivery, a foreign-school delivery/student, and a removed teacher assignment; each
   must return `404 NOT_FOUND`. A student caller must receive `403 FORBIDDEN`. Confirm limits above
   100 return `400 VALIDATION_ERROR`.
6. With query logging/counting enabled in the e2e test, request two different page sizes and verify
   the list executes the same number of aggregate queries.

## Lesson un-released during a student session

**Goal:** Verify lesson visibility changes immediately without deleting a student's completion.

**Preconditions:** The student session above has completed a released lesson. The teacher is
actively assigned to the delivery and can manage releases.

1. While the student session remains active, have the teacher remove the lesson release with
   `DELETE /api/v1/deliveries/:id/releases/lessons/:lessonId`.
2. The student's next content, asset-access, and completion requests for that lesson must each
   return `404 NOT_FOUND`.
3. Reread progress and the course list. Both totals and completed counts must drop for the hidden
   lesson, while `completedLessons` remains no greater than `totalLessons`.
4. Release the lesson again. The lesson returns to the total and its previous completion counts
   again; the completion was retained while the lesson was hidden.

## Subscription expires during a student session

**Goal:** Verify read access stops on expiry and returns after renewal without losing progress.

**Preconditions:** An active student enrollment in a delivery with released lessons and at least
one recorded completion.

1. Let the school-course subscription expire using the database business date, without changing
   the student's session or enrollment.
2. `GET /api/v1/learning/courses` must still list the enrolled course with
   `subscriptionActive: false`.
3. Requests for the delivery outline, lesson content, and referenced lesson asset must each return
   `403 SUBSCRIPTION_EXPIRED`.
4. Renew the subscription with `POST /api/v1/subscriptions/:id/renew`.
5. Repeat the outline, content, and asset requests; expect normal access. Progress and the course
   list must retain their pre-expiry totals and completion counts.

## Student removed from a delivery

**Goal:** Verify ending enrollment immediately removes access for the existing student session.

**Preconditions:** An active student session with an ACTIVE enrollment in an ACTIVE delivery that
has a released student lesson.

1. As an authorized administrator, remove the student's enrollment with
   `DELETE /api/v1/deliveries/:id/enrollments/:studentId`.
2. On the next request, the student's course list must omit the delivery. Outline, progress,
   content, asset-access, and completion requests for that delivery must return `404 NOT_FOUND`.

## Course authoring and lesson content

**Preconditions:** Platform admin with `curriculum.read`, `curriculum.write`, `asset.read`, and
`asset.write`; isolated test database and test storage.

1. Create a course and read `GET /api/v1/courses/:id/outline`; verify course fields and `modules: []`.
2. Add modules and lessons; verify position order, module nesting, and empty child lists in the outline.
3. Reorder modules and lessons and reread the outline after each change to verify the hierarchy and
   positions. There is no API route for moving a lesson between modules.
4. Verify status transitions and archive cascades: active descendants archive, drafts stay draft,
   and reactivation does not revive archived descendants. Verify lesson audience values.
5. Create matching-type assets with READY files through upload and completion, then read the lesson
   content and confirm `{ version: 0, blocks: [], assets: {} }`.
6. Save a complete tree containing TipTap, asset-backed blocks, and a two-column layout with
   `expectedVersion: 0`; reread and verify normalized blocks, asset summaries, ordered positions,
   and version `1`.
7. Reorder/move blocks and save the complete replacement tree; verify omitted blocks are removed
   and retained block IDs stay stable. An unchanged read/save round trip must not increment version.
8. Try a changed stale save and an invalid asset/block payload; verify `VERSION_CONFLICT` or
   `INVALID_LESSON_CONTENT` and no partial writes, then reload, re-apply the edit, and finish by
   saving with the current version.
