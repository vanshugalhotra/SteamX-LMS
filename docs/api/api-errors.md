# API errors

This reference describes the stable error envelope and codes; use `code` in clients and tests,
not the human-readable message.

The API error response contains `statusCode`, `code`, `message`, and `requestId`; `details` is
included when available for client errors. Branch on `code`, never on `message`. Messages are for
people and may change.

When adding an error:

1. Add it under the right domain in `API_ERROR`; the default code is its key.
2. Use the existing message helpers for not-found, not-active, and already-exists cases.
3. Add it to the error-code test and update this table.

Released error codes are part of the API contract and should not be renamed.

## Catalog

Statuses below are the statuses thrown by backend call sites. `details` is omitted unless listed.
The `HTTP_ERROR_CODES` fallback codes are also included; `HTTP_ERROR` is used when a status has no
fallback mapping.

| Code                                     | HTTP status | When it happens                                                              | Extra `details`                         |
| ---------------------------------------- | ----------: | ---------------------------------------------------------------------------- | --------------------------------------- |
| `ASSET_NOT_READY`                        |         409 | Asset has no ready file.                                                     | None                                    |
| `ASSET_TYPE_NOT_SUPPORTED`               |         400 | Upload type is unsupported.                                                  | None                                    |
| `ASSIGNMENT_AUTO_GRADED`                 |         409 | A teacher tries to manually grade an all-multiple-choice assignment.         | None                                    |
| `ASSIGNMENT_BLUEPRINT_INVALID`           |         409 | An assignment blueprint is incomplete or invalid for publishing.             | Blueprint problem array                 |
| `ASSIGNMENT_CONTENT_LOCKED`              |         409 | Assignment content is locked by status, submissions, or template-copy rules. | None                                    |
| `ASSIGNMENT_DUE_DATE_REQUIRED`           |         409 | An assignment has no due date at publish time.                               | None                                    |
| `ASSIGNMENT_HAS_SUBMISSIONS`             |         409 | An assignment with submissions cannot be deleted.                            | None                                    |
| `ASSIGNMENT_LESSON_NOT_STUDENT_FACING`   |         409 | An anchored lesson is teacher-only.                                          | None                                    |
| `ASSIGNMENT_UNPUBLISHED_FROM_DRAFT`      |         409 | A never-published draft cannot be unpublished.                               | None                                    |
| `AUTHENTICATION_FAILED`                  |         401 | Credentials or authentication token are invalid.                             | None                                    |
| `BAD_REQUEST`                            |         400 | Framework bad request without a more specific code.                          | None                                    |
| `CANNOT_DEACTIVATE_SELF`                 |         400 | A user tries to change their own status.                                     | None                                    |
| `CANNOT_RESET_OWN_PASSWORD`              |         400 | A user tries to reset their own password through the admin flow.             | None                                    |
| `CLASS_SECTION_EXISTS`                   |         409 | A class section conflicts with an existing section.                          | None                                    |
| `CONFLICT`                               |         409 | Generic conflict, including an unmapped unique constraint.                   | None                                    |
| `DUPLICATE_REQUEST`                      |         409 | A retry supplied an ID that already identifies a processed request.          | None                                    |
| `COURSE_NOT_ACTIVE`                      |         409 | A subscription operation requires an active course.                          | None                                    |
| `DATABASE_QUERY_TIMEOUT`                 |         503 | A database statement exceeded the configured statement timeout.              | None                                    |
| `DATABASE_UNAVAILABLE`                   |         503 | The runtime pool cannot acquire a database connection before its timeout.    | None                                    |
| `DELIVERY_ALREADY_EXISTS`                |         409 | A delivery already exists for this school, course, label, and academic year. | None                                    |
| `DELIVERY_CAP_BELOW_ACTIVE`              |         409 | A delivery cap would fall below active deliveries.                           | None                                    |
| `DELIVERY_LIMIT_REACHED`                 |         409 | The active delivery limit has been reached.                                  | None                                    |
| `DELIVERY_NOT_ACTIVE`                    |         409 | An operation requires an active delivery.                                    | None                                    |
| `EMPTY_UPDATE`                           |         400 | An update request contains no fields.                                        | `{ field: "body", errors: string[] }[]` |
| `ENROLLMENT_NOT_ACTIVE`                  |         409 | A completed enrollment is removed.                                           | None                                    |
| `ENROLLMENT_NOT_FOUND`                   |         404 | An enrollment does not exist in scope.                                       | None                                    |
| `FIELD_NOT_APPLICABLE`                   |         400 | A supplied field does not apply to the user type.                            | None                                    |
| `FORBIDDEN`                              |         403 | Generic access denial.                                                       | None                                    |
| `HTTP_ERROR`                             |      Varies | An HTTP status has no code in `HTTP_ERROR_CODES`.                            | None                                    |
| `INTERNAL_ERROR`                         |         500 | An unexpected server error occurs.                                           | None                                    |
| `INVALID_CURRENT_PASSWORD`               |         400 | The current password is incorrect.                                           | None                                    |
| `INVALID_LESSON_CONTENT`                 |         400 | Lesson content fails validation.                                             | Validation issue array                  |
| `INVALID_ORDER`                          |         400 | The supplied order omits or repeats parent items.                            | None                                    |
| `INVALID_STATUS_TRANSITION`              |         409 | A content status transition is not allowed.                                  | None                                    |
| `INVALID_STEAMX_ID`                      |         400 | A SteamX ID does not match the school format.                                | None                                    |
| `LESSON_NOT_FOUND`                       |         404 | A lesson is not in the delivery course.                                      | None                                    |
| `LESSON_NOT_RELEASABLE`                  |         409 | A lesson is no longer eligible for release.                                  | `{ reason: string }`                    |
| `MODULE_NOT_ACTIVE`                      |         409 | An operation requires an active module.                                      | None                                    |
| `MODULE_NOT_FOUND`                       |         404 | A module is not in the delivery course.                                      | None                                    |
| `NOT_FOUND`                              |         404 | A requested resource does not exist in scope.                                | None                                    |
| `ORIGIN_NOT_ALLOWED`                     |         403 | A write request has an unapproved origin.                                    | None                                    |
| `PARENT_NOT_ACTIVE`                      |         409 | A parent course must be active.                                              | None                                    |
| `PASSWORD_CHANGE_REQUIRED`               |         403 | The account must change its password before protected actions.               | None                                    |
| `PASSWORD_POLICY`                        |         400 | A password violates the password policy.                                     | Array of policy violation codes         |
| `PASSWORD_REUSED`                        |         400 | The new password matches the current password.                               | None                                    |
| `PAYLOAD_TOO_LARGE`                      |         413 | The request body is too large.                                               | None                                    |
| `PERMISSION_REQUIRED`                    |         403 | The account lacks the required permission.                                   | None                                    |
| `RELATED_DATA_CONFLICT`                  |         409 | A database operation conflicts with related records.                         | None                                    |
| `REPLACEMENT_IN_PROGRESS`                |         409 | An asset file is already being processed.                                    | None                                    |
| `RESOURCE_IN_USE`                        |         409 | A resource has dependent records or usages.                                  | `{ blockers: string[] }` when available |
| `ROLE_CONFIGURATION_ERROR`               |         500 | A user's role configuration is invalid.                                      | None                                    |
| `SCHOOL_CODE_EXISTS`                     |         409 | The school code is already assigned.                                         | None                                    |
| `SCHOOL_FORBIDDEN`                       |         403 | A caller who is not platform staff tries to create a school.                 | None                                    |
| `SCHOOL_INACTIVE`                        |         409 | An operation requires an active school.                                      | None                                    |
| `SCHOOL_REQUIRED`                        |         400 | The operation requires a school.                                             | None                                    |
| `STEAMX_ID_NOT_RENAMABLE`                |         400 | A platform staff SteamX ID is renamed.                                       | None                                    |
| `STEAMX_ID_TAKEN`                        |         409 | The SteamX ID is already in use.                                             | None                                    |
| `STEAMX_ID_UNAVAILABLE`                  |         409 | A SteamX ID cannot be allocated after retries.                               | None                                    |
| `STUDENT_NOT_ACTIVE`                     |         409 | An inactive student is enrolled.                                             | `{ studentIds: string[] }`              |
| `STUDENT_NOT_FOUND`                      |         404 | One or more students are outside the delivery school.                        | `{ studentIds: string[] }`              |
| `SUBMISSION_CHANGED`                     |         409 | The student resubmitted since the teacher reviewed the work.                 | None                                    |
| `SUBMISSION_GRADE_INVALID`               |         422 | A grade payload does not match the assignment's grading mode.                | `{ field: string, rule: string }[]`     |
| `SUBSCRIPTION_ALREADY_ENDED`             |         409 | An ended subscription is changed again.                                      | None                                    |
| `SUBSCRIPTION_EXPIRED`                   |         403 | The school's subscription is not active.                                     | None                                    |
| `SUBSCRIPTION_INVALID_DATE_RANGE`        |         400 | The end date is before the start date.                                       | None                                    |
| `SUBSCRIPTION_NOT_FOUND`                 |         404 | A subscription does not exist in scope.                                      | None                                    |
| `SUBSCRIPTION_OVERLAP`                   |         409 | Subscription dates overlap for the school and course.                        | None                                    |
| `TEACHER_ALREADY_ASSIGNED`               |         409 | The teacher already has an active delivery assignment.                       | None                                    |
| `TEACHER_NOT_ACTIVE`                     |         409 | An inactive teacher is assigned to a delivery.                               | None                                    |
| `TEACHER_NOT_ASSIGNED`                   |         404 | The teacher has no active delivery assignment.                               | None                                    |
| `TEMPLATE_ALREADY_PUBLISHED_TO_DELIVERY` |         409 | The template already has a copy in this delivery.                            | None                                    |
| `TOO_MANY_REQUESTS`                      |         429 | The user, IP, or login identifier exceeded its 60-second rate limit.         | None                                    |
| `UNAUTHORIZED`                           |         401 | Framework unauthorized error without a more specific code.                   | None                                    |
| `USER_HAS_HISTORY`                       |         409 | A teacher or student with history cannot be deleted.                         | `{ blockers: ["history"] }`             |
| `USER_NOT_MANAGEABLE`                    |         400 | A platform staff account is managed through a school flow.                   | None                                    |
| `VALIDATION_ERROR`                       |         400 | DTO validation fails.                                                        | `{ field: string, errors: string[] }[]` |
| `VERSION_CONFLICT`                       |         409 | Lesson content changed since it was read.                                    | `{ currentVersion: number }`            |

Other `HTTP_ERROR_CODES` entries map `400` to `BAD_REQUEST`, `401` to `UNAUTHORIZED`, `403` to
`FORBIDDEN`, `404` to `NOT_FOUND`, `409` to `CONFLICT`, `413` to `PAYLOAD_TOO_LARGE`, `429` to
`TOO_MANY_REQUESTS`, and `500` to `INTERNAL_ERROR`. A more specific exception code takes
precedence. Database pool acquisition and statement timeouts have explicit 503 mappings.
