# Testing seed data

Ready-made data for testing every admin, teacher and student screen against a **fresh development
database**. From the repository root:

```powershell
pnpm --filter @steamx/backend exec prisma migrate reset
pnpm db:test:seed
```

Copy `apps/backend/.env.example` to `apps/backend/.env` first. `migrate reset` deletes everything in
the database that `DATABASE_URL` points to. The seed refuses production mode, database names with a
`test` segment, and databases that already hold data. It runs in one transaction, so a failed run
leaves nothing behind. Code: `apps/backend/prisma/testing/seed/`.

All dates are relative to the day you seed. Reseed when "due soon" or "expiring" data has gone stale.

## Logins

Password for every account: **`Testing-password-1`**

| SteamX ID           | Role    | Use it to test                                                                  |
| ------------------- | ------- | ------------------------------------------------------------------------------- |
| `STEAMX-ADMIN`      | admin   | Everything on the admin side; every dashboard alert has data                    |
| `STEAMX-ADMIN-2`    | admin   | Managing another admin                                                          |
| `NORTH-AVAR000`     | teacher | **Main teacher.** Grading, drafts, overdue work, expired and unreleased courses |
| `NORTH-THEOM000`    | teacher | One delivery, "release more" nudge; no longer has access to Ava's Grade 5 Blue  |
| `NORTH-NOORP000`    | teacher | Inactive account: login blocked                                                 |
| `SOUTH-LIAMC000`    | teacher | School isolation: must never see NORTH data                                     |
| `WEST-WENDYS000`    | teacher | Inactive school: login blocked                                                  |
| `NORTH-ALEXM000`    | student | **Main student.** Progress, grades, feedback, hidden quiz score, expired course |
| `NORTH-RILEYB000`   | student | Nothing started: overdue work, no grades                                        |
| `NORTH-CASEYT000`   | student | Late work, a low grade that can be resubmitted                                  |
| `NORTH-JORDANE000`  | student | First login: must change password                                               |
| `NORTH-DREWF000`    | student | All lessons done in Grade 6; removed from Grade 5 Blue; completed last year     |
| `NORTH-PARKERL000`  | student | Not enrolled anywhere: empty screens                                            |
| `NORTH-SAMQ000`     | student | Inactive account that still has a submission                                    |
| `SOUTH-TAYLORR000`  | student | Two courses at another school                                                   |
| `SOUTH-CAMERONP000` | student | Submitted work waiting for Liam                                                 |
| `WEST-WINTERH000`   | student | Inactive school: login blocked                                                  |

## Subscriptions and deliveries

| School | Course                     | Subscription                    | Deliveries                                                                                                        |
| ------ | -------------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| NORTH  | Foundations of Robotics    | Active                          | Grade 5 Blue (Ava), Grade 6 (Theo), Grade 5 Green (no active teacher or students), last year's Grade 5 (inactive) |
| NORTH  | Robotics Design Studio     | Ends in 10 days, limit reached  | After-school club: nothing released                                                                               |
| NORTH  | Advanced Robotics          | Starts in 30 days               | None                                                                                                              |
| NORTH  | Drone Flight Basics        | Expired yesterday               | Drone club: work can be read but not graded                                                                       |
| SOUTH  | Foundations of Robotics    | Active                          | Grade 5 Blue (Liam)                                                                                               |
| SOUTH  | Robot Math and Measurement | Expired, current, renewed terms | Grade 5 Blue; the gapless renewal must not raise an "expiring" alert                                              |
| SOUTH  | Robotics Design Studio     | Active, never set up            | None: "no delivery" alert                                                                                         |
| WEST   | Foundations of Robotics    | Expired, school inactive        | Grade 5: use this school to test purge                                                                            |

## Curriculum and assets

- `Foundations of Robotics` has modules and lessons in every status, plus a teacher-only lesson.
  `Build a Line-Following Robot` uses every block type; `Your First Robot Program` has code, a table and
  a checklist. `Gear Ratios` (Robot Math) has no content.
- In Grade 5 Blue, `Review the Sensor Results` was archived after release and stays readable.
  `Autonomous Challenge` and the `Competition Day` module are not released.
- One draft and one archived course.
- Assets: ready image, PDF and video; a failed replacement, a failed upload, an unfinished upload, a
  processing video, and an archived PDF.

## Assignments

Templates (Foundations of Robotics): three active, one incomplete draft, one archived.
`Program Reflection` is not yet copied to a NORTH delivery, so Ava can copy it.

Grade 5 Blue covers each state:

| Assignment                   | Type and state                               | Submissions                                                                |
| ---------------------------- | -------------------------------------------- | -------------------------------------------------------------------------- |
| Sensor Basics Quiz           | Multiple choice, past due, from template     | Alex 100%, Casey 50% and late                                              |
| Design Journal               | Rubric, text and file, past due, resubmit on | Alex graded with feedback; Casey late, to grade; Drew graded; Sam ungraded |
| Explain Your Sensor Readings | Text, due in 2 days, resubmit on             | Alex to grade; Casey graded                                                |
| Robot Safety Check           | Multiple choice, due in 4 days, resubmit on  | Alex: score hidden from the student until the due date                     |
| Upload Your Robot Photo      | File upload, due in 12 days                  | None                                                                       |
| Autonomous Challenge Plan    | Published on an unreleased lesson            | None: students cannot see it                                               |
| Loops Practice (draft)       | Draft without a due date                     | None: publishing is refused until a due date is set                        |
| Team Names (unpublished)     | Unpublished                                  | Alex: still in Ava's to-grade list                                         |

## Limits

- **No files are uploaded to S3.** Seeded images, PDFs, videos and submission downloads get a link, but
  the file behind it is missing. To test viewing, upload or replace the asset in the admin library.
- With `CLEANUP_ENABLED=true` the app tidies unfinished files as it does in production: failed and
  unfinished uploads disappear after 24 hours. With `MEDIACONVERT_POLL_ENABLED=true` the processing video
  is marked failed after 2 hours.
- The seed briefly disables one submissions trigger to backdate `submitted_at`, so the database user must
  own the tables (true when the same user ran the migrations).
