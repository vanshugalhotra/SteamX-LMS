# Schools

A school is a tenant. Every school-owned row carries `school_id`, and school users are pinned to
their own school (see [Access & scope](./access.md)). See Swagger at `/api/docs` for fields and limits.

## Who may do what

Only Admin (`PLATFORM_STAFF`) holds `school.read`, `school.manage` and `school.purge`. Create, delete
and purge also assert platform staff in the service, so a customized grant can't let school staff
create or remove tenants. Teachers and students have no school routes.

## Lifecycle

- **Create**: `code` is trimmed, upper-cased and must match `^[A-Z0-9][A-Z0-9_-]{1,11}$`. A duplicate
  code returns 409 `SCHOOL_CODE_EXISTS`. The code is immutable (DB trigger) and the update DTO omits it.
- **Update**: changes any field except `code`. An empty body returns 400 `EMPTY_UPDATE`.
- **Status** (`PATCH /schools/:id/status`): `ACTIVE` or `INACTIVE`. Repeating the current status is a
  no-op. Deactivation takes effect on the next request: AuthGuard reads the school status per request
  and rejects the school's users. School-owned writes (`resolveActiveSchool`: users, class sections,
  deliveries) return 409 `SCHOOL_INACTIVE` for an inactive school.
- **Delete** (`DELETE /schools/:id`): only for a school with no users, subscriptions or deliveries.
  Its class sections are removed with it. Otherwise it returns 409 `RESOURCE_IN_USE` with
  `details.blockers`. The school row is locked for the check, so a concurrent insert can't slip in.
- **Purge** (`POST /schools/:id/purge`): irreversible removal of an `INACTIVE` school with no unexpired
  subscription, confirmed by the exact `confirmSchoolCode`. It returns rows deleted per table, keyed by
  table name. Errors: 400 `SCHOOL_CONFIRMATION_MISMATCH`, 404, 409 `SCHOOL_NOT_INACTIVE` /
  `SCHOOL_HAS_ACTIVE_SUBSCRIPTION`, 403 `SCHOOL_PURGE_PERMISSION_REQUIRED` (DB grant missing).
  It runs with its own 10-minute statement timeout and queues S3 cleanup of `submissions/<schoolId>/`
  ([Storage](./storage.md#cleanup-queue)).
  Operations steps: [School purge runbook](./operations/runbooks/school-purge.md).

## Used by other modules

`SchoolsService.resolveActiveSchool(actor, schoolId?)` resolves the caller's school for school-owned
writes. Platform staff must pass a `schoolId` (400 `SCHOOL_REQUIRED`). A school user passing another
school's ID gets 404. An inactive school gets 409 `SCHOOL_INACTIVE`.

## Audit logging

Create, update, status change, delete and purge log `actorId` and `schoolId`. Purge also logs the
school code and the deleted-row counts.
