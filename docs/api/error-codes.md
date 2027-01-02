# API error codes

## Envelope and details

Responses use `{ statusCode, code, message, details?, requestId }`; `details` is omitted when
there is no structured detail.

```json
{ "statusCode": 404, "code": "NOT_FOUND", "message": "Resource not found", "requestId": "..." }
```

`VALIDATION_ERROR` details are an array of field paths and validation messages. Subscription grant
`NOT_FOUND` uses the same shape to name the missing id (`schoolId` or `courseId`):

```json
[{ "field": "profile.email", "errors": ["Email must be valid."] }]
```

`PASSWORD_POLICY` details list every violated rule: `PASSWORD_LENGTH`, `PASSWORD_WHITESPACE`,
`PASSWORD_LOWERCASE`, `PASSWORD_UPPERCASE`, `PASSWORD_NUMBER`, `PASSWORD_SPECIAL`, `PASSWORD_COMMON`,
`PASSWORD_CONTAINS_STEAMX_ID`:

```json
["PASSWORD_UPPERCASE", "PASSWORD_SPECIAL"]
```

Other code-specific details are module-owned: `ASSIGNMENT_BLUEPRINT_INVALID` uses
`BlueprintProblem[]` (`path`, `rule`, `message`); `INVALID_LESSON_CONTENT` and `SUBMISSION_INVALID`
use issue arrays; `LESSON_NOT_RELEASABLE` uses `{ reason }`; `RESOURCE_IN_USE` and `USER_HAS_HISTORY`
may use `{ blockers }`; `STUDENT_NOT_FOUND` and `STUDENT_NOT_ACTIVE` use `{ studentIds }`;
`SUBMISSION_GRADE_INVALID` uses grading issues; and `VERSION_CONFLICT` uses `{ currentVersion }`.

One code does not come from the backend: CloudFront answers every `/api/*` call with 503 `MAINTENANCE`
during [maintenance](../operations/runbooks/maintenance.md). Its details are `{ endsAt, remainingSeconds }`
(epoch milliseconds and seconds), both null without a timer. It has no `requestId`.

## Status convention

- 400: malformed requests and validation failures.
- 401: unauthenticated requests.
- 403: role, permission, and origin denials.
- 404: missing or cross-school resources.
- 409: state conflicts.
- 422: only where already used.
- 429: throttled requests.
- 503: database or file-storage dependency unavailable or timed out; safe to retry.
- 500: generic unexpected failures.

## Catalogue

Statuses and modules below are derived from backend throw sites and the global fallback map.
`ROLE_CONFIGURATION_ERROR` is internal and is rewritten to `INTERNAL_ERROR` on the wire.

| Code                                            |    HTTP status | Meaning                                                                  | Module                                                                                                                 |
| ----------------------------------------------- | -------------: | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `ASSET_NOT_READY`                               |            409 | Asset has no ready file.                                                 | assets                                                                                                                 |
| `ASSET_TYPE_NOT_SUPPORTED`                      |            400 | Upload type is unsupported.                                              | assets                                                                                                                 |
| `ASSIGNMENT_AUTO_GRADED`                        |            409 | Automatic grading prevents manual grading.                               | assignments                                                                                                            |
| `ASSIGNMENT_BLUEPRINT_INVALID`                  |            409 | Assignment blueprint cannot be activated.                                | assignments                                                                                                            |
| `ASSIGNMENT_CONTENT_LOCKED`                     |            409 | Assignment content cannot be edited in its current state.                | assignments                                                                                                            |
| `ASSIGNMENT_DUE_DATE_REQUIRED`                  |            409 | A due date is required before publishing.                                | assignments                                                                                                            |
| `ASSIGNMENT_HAS_SUBMISSIONS`                    |            409 | An assignment with submissions cannot be deleted.                        | assignments                                                                                                            |
| `ASSIGNMENT_LESSON_NOT_STUDENT_FACING`          |            409 | An assignment references a teacher-only lesson.                          | assignments                                                                                                            |
| `ASSIGNMENT_TEMPLATE_ARCHIVED`                  |            409 | Archived templates are read-only.                                        | assignments                                                                                                            |
| `ASSIGNMENT_TEMPLATE_COURSE_ARCHIVED`           |            409 | Templates cannot be created for archived courses.                        | assignments                                                                                                            |
| `ASSIGNMENT_TEMPLATE_INVALID_STATUS_TRANSITION` |            409 | A template cannot return to draft.                                       | assignments                                                                                                            |
| `ASSIGNMENT_UNPUBLISHED_FROM_DRAFT`             |            409 | A draft assignment cannot be unpublished.                                | assignments                                                                                                            |
| `AUTHENTICATION_FAILED`                         |            401 | Credentials or authentication token are invalid.                         | auth                                                                                                                   |
| `BAD_REQUEST`                                   |            400 | Fallback for an uncoded bad request.                                     | common filter                                                                                                          |
| `CANNOT_DEACTIVATE_SELF`                        |            400 | A user cannot change their own status.                                   | users                                                                                                                  |
| `CANNOT_DELETE_SELF`                            |            400 | A user cannot delete their own account.                                  | users                                                                                                                  |
| `CANNOT_RESET_OWN_PASSWORD`                     |            400 | Use the change-password flow for your own password.                      | users                                                                                                                  |
| `CLASS_SECTION_EXISTS`                          |            409 | A class section already exists.                                          | class-sections                                                                                                         |
| `CONFLICT`                                      |            409 | Generic conflict, including unmapped unique constraints.                 | assignments, common, users                                                                                             |
| `COURSE_NOT_ACTIVE`                             |            409 | The course must be active for this operation.                            | deliveries, subscriptions                                                                                              |
| `DATABASE_QUERY_TIMEOUT`                        |            503 | A database statement exceeded its timeout.                               | common                                                                                                                 |
| `DATABASE_UNAVAILABLE`                          |            503 | The database is unreachable, or a connection or transaction timed out.   | common                                                                                                                 |
| `DELIVERY_ALREADY_EXISTS`                       |            409 | The delivery already exists for the selected course and period.          | deliveries                                                                                                             |
| `DELIVERY_CAP_BELOW_ACTIVE`                     |            409 | The delivery cap is below the active delivery count.                     | subscriptions                                                                                                          |
| `DELIVERY_LIMIT_REACHED`                        |            409 | The active delivery limit has been reached.                              | deliveries                                                                                                             |
| `DELIVERY_NOT_ACTIVE`                           |            409 | The delivery must be active for this operation.                          | assignments, deliveries                                                                                                |
| `DUPLICATE_REQUEST`                             |            409 | The request was already processed.                                       | assignments, users                                                                                                     |
| `EMAIL_TAKEN`                                   |            409 | The email is already used by another user.                               | users                                                                                                                  |
| `EMPTY_UPDATE`                                  |            400 | An update request contains no fields.                                    | assignments, class-sections, curriculum, schools, subscriptions, users                                                 |
| `ENROLLMENT_NOT_ACTIVE`                         |            409 | A completed enrollment cannot be removed.                                | deliveries                                                                                                             |
| `ENROLLMENT_NOT_FOUND`                          |            404 | The enrollment is missing from the delivery.                             | deliveries                                                                                                             |
| `FIELD_NOT_APPLICABLE`                          |            400 | A supplied field does not apply to this user type.                       | users                                                                                                                  |
| `FORBIDDEN`                                     |            403 | Access is denied by role or permission checks.                           | auth, common filter, dashboard, learning                                                                               |
| `HTTP_ERROR`                                    |         Varies | Fallback when no code is mapped for an HTTP status.                      | common filter                                                                                                          |
| `INTERNAL_ERROR`                                |            500 | An unexpected server failure.                                            | common filter                                                                                                          |
| `INVALID_CURRENT_PASSWORD`                      |            400 | The current password is incorrect.                                       | auth                                                                                                                   |
| `INVALID_LESSON_CONTENT`                        |            400 | Lesson content failed validation.                                        | curriculum                                                                                                             |
| `INVALID_ORDER`                                 |            400 | The supplied order does not include each parent item once.               | curriculum                                                                                                             |
| `INVALID_STATUS_TRANSITION`                     |            409 | The requested content status transition is not allowed.                  | curriculum                                                                                                             |
| `INVALID_STEAMX_ID`                             |            400 | SteamX ID does not match the school format.                              | users                                                                                                                  |
| `LAST_ADMIN_CANNOT_BE_DEACTIVATED`              |            409 | The last active admin cannot be deactivated.                             | users                                                                                                                  |
| `LAST_ADMIN_CANNOT_BE_DELETED`                  |            409 | The last active admin cannot be deleted.                                 | users                                                                                                                  |
| `LESSON_ANCHORS_PUBLISHED_ASSIGNMENT`           |            409 | A lesson anchoring a published assignment cannot become teacher-only.    | curriculum                                                                                                             |
| `LESSON_NOT_ACTIVE`                             |            409 | The lesson must be active for this operation.                            | deliveries                                                                                                             |
| `LESSON_NOT_FOUND`                              |            404 | The lesson is missing from the delivery course.                          | deliveries                                                                                                             |
| `LESSON_NOT_RELEASABLE`                         |            409 | The lesson is not eligible for release.                                  | deliveries                                                                                                             |
| `MODULE_NOT_ACTIVE`                             |            409 | The module must be active for this operation.                            | deliveries                                                                                                             |
| `MODULE_NOT_FOUND`                              |            404 | The module is missing from the delivery course.                          | deliveries                                                                                                             |
| `NOT_FOUND`                                     |            404 | A resource is missing or outside the caller's scope.                     | assets, assignments, class-sections, common, curriculum, deliveries, learning, progress, schools, subscriptions, users |
| `ORIGIN_NOT_ALLOWED`                            |            403 | The request origin is not allowed.                                       | auth                                                                                                                   |
| `PARENT_NOT_ACTIVE`                             |            409 | The parent (course for a module, module for a lesson) must be active.    | curriculum                                                                                                             |
| `PASSWORD_CHANGE_REQUIRED`                      |            403 | The account must change its password before continuing.                  | auth                                                                                                                   |
| `PASSWORD_POLICY`                               |            400 | The password does not meet the password policy.                          | auth, users                                                                                                            |
| `PASSWORD_REUSED`                               |            400 | The new password must differ from the current password.                  | auth                                                                                                                   |
| `PAYLOAD_TOO_LARGE`                             |            413 | The request body exceeds the configured limit.                           | common filter                                                                                                          |
| `PERMISSION_REQUIRED`                           |            403 | The account lacks a required permission.                                 | auth                                                                                                                   |
| `RELATED_DATA_CONFLICT`                         |            409 | The operation conflicts with related records.                            | common                                                                                                                 |
| `REPLACEMENT_IN_PROGRESS`                       |            409 | An asset file is already being processed.                                | assets                                                                                                                 |
| `RESOURCE_IN_USE`                               |            409 | The resource has dependent records or usages.                            | assets, assignments, class-sections, curriculum, deliveries, schools                                                   |
| `ROLE_CONFIGURATION_ERROR`                      | 500 (internal) | The user's role configuration is invalid; rewritten to `INTERNAL_ERROR`. | users                                                                                                                  |
| `SCHOOL_CODE_EXISTS`                            |            409 | The school code is already assigned.                                     | schools                                                                                                                |
| `SCHOOL_CONFIRMATION_MISMATCH`                  |            400 | The supplied school code does not match.                                 | schools                                                                                                                |
| `SCHOOL_FORBIDDEN`                              |            403 | Only platform staff can create schools.                                  | schools                                                                                                                |
| `SCHOOL_HAS_ACTIVE_SUBSCRIPTION`                |            409 | The school has a subscription that has not expired.                      | schools                                                                                                                |
| `SCHOOL_INACTIVE`                               |            409 | The school must be active for this operation.                            | common, deliveries, subscriptions                                                                                      |
| `SCHOOL_NOT_INACTIVE`                           |            409 | The school must be inactive before purge.                                | schools                                                                                                                |
| `SCHOOL_PURGE_PERMISSION_REQUIRED`              |            403 | The database role lacks permission to purge a school.                    | schools                                                                                                                |
| `SCHOOL_REQUIRED`                               |            400 | The operation requires a school.                                         | common                                                                                                                 |
| `STEAMX_ID_NOT_RENAMABLE`                       |  No throw site | Kept for frontend compatibility.                                         | users (compatibility only)                                                                                             |
| `STEAMX_ID_TAKEN`                               |            409 | The SteamX ID is already in use.                                         | users                                                                                                                  |
| `STEAMX_ID_UNAVAILABLE`                         |            409 | A SteamX ID could not be allocated after retries.                        | users                                                                                                                  |
| `STORAGE_UNAVAILABLE`                           |            503 | S3 was throttled, timed out or failed on its side; retry later.          | storage (assets, submissions)                                                                                          |
| `STUDENT_NOT_ACTIVE`                            |            409 | The student must be active for enrollment.                               | deliveries                                                                                                             |
| `STUDENT_NOT_FOUND`                             |            404 | A student is missing from the delivery school.                           | deliveries                                                                                                             |
| `SUBMISSION_ALREADY_EXISTS`                     |            409 | A submission exists and resubmission is disabled.                        | learning                                                                                                               |
| `SUBMISSION_CHANGED`                            |            409 | The student resubmitted work before grading.                             | assignments                                                                                                            |
| `SUBMISSION_GRADE_INVALID`                      |            422 | The grade payload does not match the grading mode.                       | assignments                                                                                                            |
| `SUBMISSION_INVALID`                            |            422 | Submission answers failed validation.                                    | learning                                                                                                               |
| `SUBMISSION_UPLOAD_NOT_COMPLETE`                |            409 | The uploaded file is not ready yet.                                      | learning                                                                                                               |
| `SUBSCRIPTION_ALREADY_ENDED`                    |            409 | The subscription has already ended.                                      | subscriptions                                                                                                          |
| `SUBSCRIPTION_EXPIRED`                          |            403 | The school's subscription is not active.                                 | deliveries                                                                                                             |
| `SUBSCRIPTION_INVALID_DATE_RANGE`               |            400 | The end date is before the start date.                                   | subscriptions                                                                                                          |
| `SUBSCRIPTION_NOT_FOUND`                        |            404 | The subscription is missing from scope.                                  | subscriptions                                                                                                          |
| `SUBSCRIPTION_OVERLAP`                          |            409 | Subscription dates overlap for the school and course.                    | subscriptions                                                                                                          |
| `TEACHER_ALREADY_ASSIGNED`                      |            409 | The teacher is already assigned to the delivery.                         | deliveries                                                                                                             |
| `TEACHER_NOT_ACTIVE`                            |            409 | The teacher must be active for this operation.                           | deliveries                                                                                                             |
| `TEACHER_NOT_ASSIGNED`                          |            404 | The teacher has no active assignment to the delivery.                    | deliveries                                                                                                             |
| `TEMPLATE_ALREADY_PUBLISHED_TO_DELIVERY`        |            409 | The template already has a copy in this delivery.                        | assignments                                                                                                            |
| `TOO_MANY_REQUESTS`                             |            429 | The request exceeded a rate limit.                                       | common filter                                                                                                          |
| `UNAUTHORIZED`                                  |            401 | Fallback for an uncoded unauthorized request.                            | common filter                                                                                                          |
| `UNPROCESSABLE_ENTITY`                          |            422 | Fallback for an uncoded unprocessable request.                           | common filter                                                                                                          |
| `USER_HAS_HISTORY`                              |            409 | A user with history cannot be deleted.                                   | users                                                                                                                  |
| `USER_NOT_MANAGEABLE`                           |            400 | Platform staff accounts cannot be managed in a school flow.              | users                                                                                                                  |
| `VALIDATION_ERROR`                              |            400 | DTO validation failed.                                                   | assignments, configure-app                                                                                             |
| `VERSION_CONFLICT`                              |            409 | Lesson content changed since it was read.                                | curriculum                                                                                                             |
| `VIDEO_PLAYBACK_UNAVAILABLE`                    |            409 | The ready video has no HLS playlist.                                     | assets                                                                                                                 |

## Defined outside `API_ERROR`

`UPLOAD_NOT_COMPLETE`, `MIME_NOT_ALLOWED`, `FILE_SIZE_INVALID`, `FILE_TOO_SMALL`, and
`FILE_TOO_LARGE` are module codes. Lesson-content issue codes (`INVALID_CONTENT`, `INVALID_ID`,
`DUPLICATE_ID`, `BLOCK_ID_IN_USE`, `BLOCK_TYPE_NOT_SUPPORTED`, `UNKNOWN_FIELD`, `ASSET_REQUIRED`,
`ASSET_NOT_ALLOWED`, `ASSET_NOT_FOUND`, `ASSET_TYPE_MISMATCH`, `ASSET_ARCHIVED`, `ASSET_NOT_READY`,
`TOO_MANY_BLOCKS`, `TOO_LONG`, `INVALID_CHARACTER`, `TOO_MANY_NODES`, `DEPTH_EXCEEDED`, `INVALID_LINK`,
`UNSUPPORTED_ATTRIBUTE`, `UNSUPPORTED_NODE`, and `UNSUPPORTED_MARK`) appear inside `details`.
Unify these during module reviews.

## Asset file `lastError` values

A `FAILED` asset file returns `lastError` in its file state (200, not an error response):
`SIZE_MISMATCH`, `TYPE_MISMATCH`, `FILE_TOO_LARGE`, `CONTENT_NOT_RECOGNIZED`,
`ASSET_TYPE_NOT_SUPPORTED`, `PROCESSING_FAILED`, `MEDIACONVERT_JOB_FAILED`, `PROCESSING_TIMED_OUT`.
See [Assets](../assets.md).

## Frontend-dependent (do not rename or change status)

`PASSWORD_CHANGE_REQUIRED`, `SCHOOL_REQUIRED`, `SCHOOL_INACTIVE`, `CANNOT_RESET_OWN_PASSWORD`,
`STEAMX_ID_NOT_RENAMABLE`, `STEAMX_ID_TAKEN`, `INVALID_STEAMX_ID`, `USER_NOT_MANAGEABLE`,
`RESOURCE_IN_USE`, `CLASS_SECTION_EXISTS`, `SCHOOL_CODE_EXISTS`, `SUBSCRIPTION_OVERLAP`,
`DELIVERY_CAP_BELOW_ACTIVE`, `VERSION_CONFLICT`, `PASSWORD_POLICY`, and `VALIDATION_ERROR`;
statuses `401`, `403`, `404`, `408`, `413`, `429`, and `500`.

## Rules for module reviews

- Do not rename or remove a code without telling the frontend.
- Give each new situation a new code.
- Tests assert codes, never message wording.
- Cross-school resources return 404.
- Messages are user-safe and explain what to do.
- Add each new code to `api-errors.ts` and this table.
