# Schools

A school is a tenant. Every school-owned row carries `school_id`, and school users are pinned to
their own school (see [Access & scope](./access.md)). See Swagger at `/api/docs` for fields and limits.

## Lifecycle

- **Create**: `code` is trimmed, upper-cased and must match `^[A-Z0-9][A-Z0-9_-]{1,11}$`. A duplicate
  code returns 409 `SCHOOL_CODE_EXISTS`. The code is immutable (DB trigger) and the update DTO omits it.
- **Update**: changes any field except `code`. An empty body returns 400 `EMPTY_UPDATE`.
- **Status** (`PATCH /schools/:id/status`): `ACTIVE` or `INACTIVE`. Repeating the current status is a
  no-op. Deactivation takes effect on the next request: AuthGuard reads the school status per request
  and rejects the school's users. School-owned writes (`resolveActiveSchool`: users, class sections,
  deliveries) return 409 `SCHOOL_INACTIVE` for an inactive school. Those writes resolve the
  school through `SchoolsService.resolveActiveSchool`: platform staff must pass `schoolId`
  (400 `SCHOOL_REQUIRED`), and school users are pinned to their own school.
- **Delete** (`DELETE /schools/:id`): only for a school with no users, subscriptions or deliveries.
  Its class sections are removed with it. Otherwise it returns 409 `RESOURCE_IN_USE` with
  `details.blockers`. The school row is locked for the check, so a concurrent insert can't slip in.
- **Purge** (`POST /schools/:id/purge`): irreversible removal of an `INACTIVE` school with no unexpired
  subscription, confirmed by the exact `confirmSchoolCode`. It returns rows deleted per table, keyed by
  table name. Errors: 400 `SCHOOL_CONFIRMATION_MISMATCH`, 404, 409 `SCHOOL_NOT_INACTIVE` /
  `SCHOOL_HAS_ACTIVE_SUBSCRIPTION`, 403 `SCHOOL_PURGE_PERMISSION_REQUIRED` (DB grant missing).
  Admins can start this from the Danger zone at the bottom of the school page after deactivation and must type the
  exact school code. It runs with its own 10-minute statement timeout and queues S3 cleanup of
  `submissions/<schoolId>/` ([Storage](./storage.md#cleanup-queue)).
  Operations steps: [School purge runbook](./operations/runbooks/school-purge.md).

## Admin screens

- **School page** (`/schools/:id`): details plus counts, read as `total` from the existing lists. Each
  count links to the list with the same filter. Counts are for active records; classes have no status.
- **After creating a school**, the admin is offered the next steps. Class, teacher and subscription forms
  accept `?schoolId=` and ignore a school that is unknown or inactive.
- **Activating a school** asks first, because its users can sign in again at once.
- **Contact phone** format is checked in the frontend only, and only when the value was changed.

## List

`GET /schools`: `q` matches name, code, street address, city or state; filter `status`; sort `name`
(default), `code` or `created`. Shared rules for `q`, `sort` and `order` are in [Architecture](./architecture/architecture.md#list-queries).
