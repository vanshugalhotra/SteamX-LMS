# Class sections

A class section (`className` + `sectionName`, e.g. "Grade 7" / "B") groups a school's students. Each
student profile points at its current section. Deliveries and enrollments don't reference sections.
See Swagger at `/api/docs` for fields and limits.

## Who may do what

| Role    | Permissions                                | Scope                         |
| ------- | ------------------------------------------ | ----------------------------- |
| Admin   | `classsection.read`, `classsection.manage` | Any school; `schoolId` filter |
| Teacher | `classsection.read`                        | Own school only               |
| Student | none                                       | —                             |

The scope comes from the authenticated actor and sits inside every repository query. A section in
another school returns 404, the same as a missing one. A teacher passing another school's
`schoolId` to the list route also gets 404.

## Rules

- **Create** requires an `ACTIVE` school (`resolveActiveSchool`). Admin must pass `schoolId`.
  `sectionName` defaults to `All` in the database when omitted.
- **Names** are trimmed, non-empty and at most 50 characters. They are unique per school, ignoring case
  (DB index `class_sections_school_names_uq`). A duplicate on create or rename returns 409
  `CLASS_SECTION_EXISTS`.
- **Update** renames only. `schoolId` can't be sent (whitelist) or changed (DB trigger). An empty body
  returns 400 `EMPTY_UPDATE`.
- **Delete** returns 409 `RESOURCE_IN_USE` while any student profile references the section (FK
  Restrict). Move the students first.
- **List** is paginated, searchable by `q` (class or section name), and ordered by class, section, id.

## Used by other modules

`ClassSectionsService.assertInSchool(id, schoolId)` is called by the users module when a student is
created or moved. It returns 404 unless the section belongs to that school.

## Audit logging

Create, update and delete log `actorId`, `schoolId` and `sectionId`.
