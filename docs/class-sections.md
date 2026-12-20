# Class sections

A class section (`className` + `sectionName`, e.g. "Grade 7" / "B") groups a school's students. Each
student profile points at its current section. Deliveries and enrollments don't reference sections.
See Swagger at `/api/docs` for fields and limits.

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
  It has no `sort` param.
