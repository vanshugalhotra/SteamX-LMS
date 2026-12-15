# Teacher features: frontend integration

## Overview

- Teachers can manage enrollments and assignments only for deliveries assigned to them, create students in their school, and read their school’s class sections and eligible assignment templates. Admins can also manage general users, class sections, and templates.
- API base path: `/api/v1`. Send the browser session cookie with requests (`credentials: 'include'`); it is `httpOnly`, so frontend code must not read it.
- Errors use `{ statusCode, code, message, requestId }` (and may include `details`). Treat `404 NOT_FOUND` as “not found,” whether missing or outside your scope.
- `403 PERMISSION_REQUIRED` means the role cannot do this; permitted enrollment/assignment writes can also return `403 SUBSCRIPTION_EXPIRED`. `400` means validation/domain rejection; `409` means a state conflict. Handle codes listed below, not message text.
- Common codes: `400 VALIDATION_ERROR`, `BAD_REQUEST`, `PASSWORD_POLICY`, `CANNOT_RESET_OWN_PASSWORD`; `403 PERMISSION_REQUIRED`, `SUBSCRIPTION_EXPIRED`; `404 NOT_FOUND`, `STUDENT_NOT_FOUND`, `ENROLLMENT_NOT_FOUND`; `409 DELIVERY_NOT_ACTIVE`, `STUDENT_NOT_ACTIVE`, `ENROLLMENT_NOT_ACTIVE`, `TEMPLATE_ALREADY_PUBLISHED_TO_DELIVERY`, `DUPLICATE_REQUEST`; `429 TOO_MANY_REQUESTS`.

For exhaustive schemas and examples, use [Swagger](/api/docs) when enabled.

## Student list and enrollment

### List students in a delivery

For viewing the students and enrollment state for a delivery.

- **Endpoint:** `GET /api/v1/deliveries/{deliveryId}/enrollments`
- **Query:** `page` (default `1`, range `1–100000`), `limit` (default `20`, range `1–100`), optional `status` (`ACTIVE`, `REMOVED`, or `COMPLETED`). Omitting `status` includes all statuses.
- **Example:** `GET /api/v1/deliveries/…/enrollments?status=ACTIVE&page=1&limit=20`
- **Response (200):**
  ```json
  {
    "page": 1,
    "limit": 20,
    "total": 1,
    "items": [
      {
        "id": "…",
        "studentId": "…",
        "name": "Sam Student",
        "steamxId": "…",
        "classSection": { "id": "…", "className": "Grade 8", "sectionName": "A" },
        "status": "ACTIVE",
        "enrolledAt": "2026-01-01T00:00:00.000Z",
        "enrolledBy": { "id": "…", "name": "Teacher" },
        "endedAt": null,
        "endedBy": null
      }
    ]
  }
  ```
- **Errors:** `400 BAD_REQUEST` (bad UUID) or `VALIDATION_ERROR`; `401 AUTHENTICATION_FAILED`; `403 PERMISSION_REQUIRED`; `404 NOT_FOUND` (delivery unavailable or not assigned to you).
- **UI notes:** Show `status`; removed and completed rows remain in this history list. A delivery outside the teacher’s scope is returned as not found.

### Find students to enroll (picker)

For finding active students in the delivery’s school who are not actively enrolled in that delivery.

- **Endpoint:** `GET /api/v1/deliveries/{deliveryId}/enrollable-students`
- **Query:** optional `search` (2–100 characters after trimming; matches name or SteamX ID), plus `page` and `limit` as above. Omitting `search` browses all matches.
- **Example:** `GET /api/v1/deliveries/…/enrollable-students?search=sam&page=1&limit=20`
- **Response (200):** Each item has exactly four fields:
  ```json
  {
    "page": 1,
    "limit": 20,
    "total": 1,
    "items": [
      {
        "id": "…",
        "name": "Sam Student",
        "steamxId": "…",
        "classSection": { "id": "…", "className": "Grade 8", "sectionName": "A" }
      }
    ]
  }
  ```
- **Errors:** `400 BAD_REQUEST` (bad UUID) or `VALIDATION_ERROR` (including search shorter than 2); `401 AUTHENTICATION_FAILED`; `403 PERMISSION_REQUIRED`; `404 NOT_FOUND` (delivery unavailable or not assigned).
- **UI notes:** A newly created student appears here without an enrollment. An active enrollment removes them from the picker; removing that enrollment makes them findable again.

### Enroll students and remove an enrollment

For enrolling one or more students in a delivery or removing one active enrollment.

- **Enroll:** `POST /api/v1/deliveries/{deliveryId}/enrollments`
- **Body:** `{"studentIds":["<student UUID>"]}`. The array must contain 1–500 UUIDs; bulk enrollment is supported (a single student is an array of one).
- **Response (200):** `{"enrolled":1,"reactivated":0,"alreadyEnrolled":0}`. Previously removed rows count as `reactivated`; already-active rows count as `alreadyEnrolled`. Repeated IDs are processed once. Validation happens before the transaction, so an invalid batch does not partially enroll.
- **Remove:** `DELETE /api/v1/deliveries/{deliveryId}/enrollments/{studentId}`; success is `204` with no body. Repeating a removal is also `204`.
- **Errors:** Enroll: `400 BAD_REQUEST` or `VALIDATION_ERROR`; `401 AUTHENTICATION_FAILED`; `403 PERMISSION_REQUIRED` or `SUBSCRIPTION_EXPIRED`; `404 NOT_FOUND` (delivery) or `STUDENT_NOT_FOUND`; `409 DELIVERY_NOT_ACTIVE` or `STUDENT_NOT_ACTIVE`. Remove: `400 BAD_REQUEST`; `401 AUTHENTICATION_FAILED`; `403 PERMISSION_REQUIRED`; `404 NOT_FOUND` or `ENROLLMENT_NOT_FOUND`; `409 ENROLLMENT_NOT_ACTIVE` (completed enrollment).
- **UI notes:** Confirm before removing: the student leaves the teacher’s reset-password scope, but remains findable in the picker. Completed enrollments cannot be removed.

## Create and reset student accounts

### Create a student

For creating a student profile; this does not enroll the student in any delivery.

- **Endpoint:** `POST /api/v1/users/students`
- **Body fields:** required `name` (trimmed, 1–120 characters), `password`, `classSectionId`; optional `guardianName` (nullable, up to 120 characters), `schoolId` and client-supplied UUID `id`. A teacher’s school is resolved from the signed-in account; an out-of-school `schoolId` or section returns 404.
- **Example:** `{"name":"Sam Student","password":"<initial password>","classSectionId":"<section UUID>","guardianName":null}`
- **Response (201):** Public user profile; no password is returned:
  ```json
  {
    "id": "…",
    "steamxId": "…",
    "name": "Sam Student",
    "email": null,
    "status": "ACTIVE",
    "role": { "key": "…", "name": "Student" },
    "userType": "STUDENT",
    "schoolId": "…",
    "createdAt": "…",
    "mustChangePassword": true,
    "profile": { "guardianName": null, "classSectionId": "…" }
  }
  ```
- **Errors:** `400 VALIDATION_ERROR` or `PASSWORD_POLICY`; `401 AUTHENTICATION_FAILED`; `403 PERMISSION_REQUIRED`; `404 NOT_FOUND` (school/section not found or outside scope); `409 DUPLICATE_REQUEST`, `SCHOOL_INACTIVE`, or `STEAMX_ID_UNAVAILABLE`; `429 TOO_MANY_REQUESTS`.
- **UI notes:** After creation, offer **Enroll in a delivery** and call the enrollment endpoint above. If that call fails, the student still exists and can be found in the picker.

### Reset a student’s password

For setting a new password for a student currently actively enrolled in one of the teacher’s deliveries.

- **Endpoint:** `POST /api/v1/users/{studentId}/reset-password`
- **Body:** `{"newPassword":"<new password>"}`
- **Response:** `204 No Content`; no password or profile is returned. The password is replaced, existing sessions are invalidated, and the next successful login has `mustChangePassword: true`; changing it through the login flow clears that flag.
- **Errors:** `400 VALIDATION_ERROR`, `PASSWORD_POLICY`, or `CANNOT_RESET_OWN_PASSWORD`; `401 AUTHENTICATION_FAILED`; `403 PERMISSION_REQUIRED`; `404 NOT_FOUND` (including a student not currently in the teacher’s reset scope); `429 TOO_MANY_REQUESTS`.
- **UI notes:** The teacher supplies the new password. Give it to the student through a trusted, private channel and tell them to change it at login. Never log, persist, or cache it.

## Class-section dropdown

For choosing the student’s class section in the create form. The teacher flow uses the read endpoints; class-section writes are outside this flow.

- **List:** `GET /api/v1/class-sections`; optional `q` (up to 100 characters), `schoolId` (UUID), `page`, and `limit`. Teachers see their school’s sections; requesting another school returns 404.
- **Detail:** `GET /api/v1/class-sections/{id}`.
- **Example:** `GET /api/v1/class-sections?page=1&limit=100`
- **Response (200):** List uses `{ "page": 1, "limit": 20, "total": 1, "items": [...] }`; each section has `id`, `schoolId`, `className`, `sectionName`, `createdAt`, and `updatedAt`. Detail returns one section with those same fields.
  ```json
  {
    "page": 1,
    "limit": 100,
    "total": 1,
    "items": [
      {
        "id": "…",
        "schoolId": "…",
        "className": "Grade 8",
        "sectionName": "A",
        "createdAt": "…",
        "updatedAt": "…"
      }
    ]
  }
  ```
- **Errors:** `400 BAD_REQUEST` (bad ID) or `VALIDATION_ERROR`; `401 AUTHENTICATION_FAILED`; `403 PERMISSION_REQUIRED`; `404 NOT_FOUND`.
- **UI notes:** Populate the dropdown from the list; use the selected section’s `id` as `classSectionId`.

## Assignment templates

For choosing an active template for a delivery’s course. Teachers can read but cannot create or edit templates.

- **List:** `GET /api/v1/assignment-templates`; optional `courseId`, `moduleId`, `lessonId`, `status`, `page`, and `limit`. Pass the current delivery’s `courseId`; only ACTIVE templates for courses with an active delivery assignment for this teacher are returned.
- **Detail:** `GET /api/v1/assignment-templates/{id}`.
- **Example:** `GET /api/v1/assignment-templates?courseId=<delivery course UUID>&page=1&limit=20`
- **Response (200):** The paginated list returns summaries (not `blueprint`), including `id`, `courseId`, `moduleId`, `lessonId`, `title`, `status`, `itemCount`, `itemTypes`, `hasRubric`, `allowResubmission`, `createdAt`, and `updatedAt`. Detail adds `description`, `createdById`, and the full `blueprint`.
  ```json
  {
    "page": 1,
    "limit": 20,
    "total": 1,
    "items": [
      {
        "id": "…",
        "courseId": "…",
        "moduleId": null,
        "lessonId": null,
        "title": "Solar system review",
        "status": "ACTIVE",
        "itemCount": 1,
        "itemTypes": ["SINGLE_CHOICE"],
        "hasRubric": false,
        "allowResubmission": false,
        "createdAt": "…",
        "updatedAt": "…"
      }
    ]
  }
  ```
- **Errors:** List: `400 VALIDATION_ERROR`, `401 AUTHENTICATION_FAILED`, `403 PERMISSION_REQUIRED`. Detail: `400 BAD_REQUEST` (bad ID), `401 AUTHENTICATION_FAILED`, `403 PERMISSION_REQUIRED`, `404 NOT_FOUND` (including hidden templates).
- **UI notes:** A detail blueprint includes option `isCorrect` answer keys. Keep it in teacher-only UI; do not expose it in student-facing views.

## Create an assignment from a template

For creating a DRAFT assignment copy from an ACTIVE template in the delivery’s course.

- **Endpoint:** `POST /api/v1/deliveries/{deliveryId}/assignments/from-template`
- **Body fields:** required `templateId`; optional `title` (1–200 characters), `description` (up to 2000), `dueAt` (strict date-time or `null`), `allowResubmission` (boolean), and `rubric` (exactly four entries with `name` and nullable `description`).
- **Example:** `{"templateId":"<template UUID>","title":"Solar system review","dueAt":"2026-12-20T23:59:00.000Z"}`
- **Response (201):** A `DeliveryAssignmentResponseDto`, created with `status: "DRAFT"`. For example:
  ```json
  {
    "id": "…",
    "title": "Solar system review",
    "status": "DRAFT",
    "dueAt": "…",
    "moduleId": null,
    "lessonId": null,
    "allowResubmission": false,
    "hasRubric": false,
    "itemCount": 1,
    "submissionCount": 0,
    "gradedCount": 0,
    "publishedAt": null,
    "createdAt": "…",
    "updatedAt": "…",
    "description": null,
    "rubric": null,
    "items": [
      {
        "id": "…",
        "position": 1,
        "type": "SINGLE_CHOICE",
        "prompt": "Choose the correct answer.",
        "config": null,
        "options": []
      }
    ],
    "contentEditable": false
  }
  ```
  Copied answer keys are omitted.
- **Errors:** `400 BAD_REQUEST` or `VALIDATION_ERROR`; `401 AUTHENTICATION_FAILED`; `403 PERMISSION_REQUIRED` or `SUBSCRIPTION_EXPIRED`; `404 NOT_FOUND` (delivery/template); `409 DELIVERY_NOT_ACTIVE` or `TEMPLATE_ALREADY_PUBLISHED_TO_DELIVERY`.
- **UI notes:** A given template can be copied only once per delivery. For creating from scratch, use `POST /api/v1/deliveries/{deliveryId}/assignments`; see [Assignments](../assignments.md) and Swagger for its blueprint fields.

## What teachers cannot do

Hide these user-management actions in the teacher UI; each returns `403 PERMISSION_REQUIRED` to a teacher.

| Action                                         | Endpoint                                                                                            |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| List users / view one user                     | `GET /api/v1/users`; `GET /api/v1/users/{id}`                                                       |
| Create teachers or admins                      | `POST /api/v1/users/teachers`; `POST /api/v1/users/admins`                                          |
| Rename SteamX ID / change status / update user | `PATCH /api/v1/users/{id}/steamx-id`; `PATCH /api/v1/users/{id}/status`; `PATCH /api/v1/users/{id}` |
| Delete a user                                  | `DELETE /api/v1/users/{id}`                                                                         |

Teachers create students with `POST /api/v1/users/students`; they do not manage general user records.

## Suggested screen flows

1. **Add a new student to a delivery:** Load `GET /class-sections` → submit `POST /users/students` → offer enrollment → submit `POST /deliveries/{id}/enrollments` with the returned student `id` in `studentIds` → refresh the enrollment list.
2. **Enroll an existing student:** Search `GET /deliveries/{id}/enrollable-students` → select one or more returned `id`s → POST them as `studentIds` → refresh the picker and enrollment list.
3. **Reset a password:** Choose a currently enrolled student → collect a new password → POST `newPassword` → on `204`, hand it over privately and advise the student to change it at login.
4. **Create an assignment from a template:** Load templates with the delivery’s `courseId` → fetch a selected template’s detail if needed → POST `templateId` and any overrides to `/assignments/from-template` → display the returned DRAFT.

Removing an enrollment takes the student out of reset-password scope (`404` afterward) but leaves them findable in the picker; warn before removal.

## Gotchas

- All list endpoints use `page`, `limit`, `total`, `items`; defaults are page `1` and limit `20`, limit range `1–100`. Enrollments, picker, class sections, and template list are paginated.
- Student `name` is max 120 characters; `guardianName` max 120. Class-section `className` and `sectionName` are max 50. Assignment/template titles are max 200; descriptions max 2000.
- Student SteamX IDs are server-generated in the form `SCHOOLCODE-NAMEPARTNNN` (school-code prefix, 4–8 name letters, 3 digits). Use the returned `steamxId`; do not ask teachers to supply it.
- Passwords must be 8–100 characters, have no leading/trailing whitespace, not be a common weak password, and not contain the student’s SteamX ID (case-insensitive). Password validation failures use `PASSWORD_POLICY`.
- Authenticated requests share a configurable per-user rate limit (default 120/minute, 60-second window); create-student and reset-password can return `429 TOO_MANY_REQUESTS`. Read `Retry-After` (seconds) and retry after that interval.
- A `204` reset response contains no new password. Do not retain passwords in query caches, browser storage, logs, analytics, or error reporting. Template details contain teacher-visible answer keys (`isCorrect`); never show them to students.
- For a failed bulk enrollment, handle the error before changing local state; the request validates the entire batch before writing.
