# School report

A printable report of one school for admins: what it subscribed to, and how far teaching has got.
Code is in `apps/backend/src/school-report/` and `SchoolReportPage` in the admin schools feature.
`SchoolReportView` is the screen and `SchoolReport` the printed version, with the same numbers.
Fields are in Swagger under `GET /schools/:id/report`.

## Access

- Requires `school.read`, which only admins have. Teachers and students get 403, a missing school 404.
- Inactive schools have a report too, and it says so.
- It has no student names, grades, submissions or lesson completion. Teachers print those themselves
  ([Progress](./progress.md#printed-reports)).

## The period

`from` and `to` are optional India dates, both included. `from` after `to` returns 400
`VALIDATION_ERROR`. The period decides only:

- **Taught in period**: lessons whose taught mark was made on those days.
- **Subscriptions listed**: those that overlap the period (`termOverlapsPeriod`).
- **Inactive deliveries**: shown only when a lesson was taught in the period. Active ones always show.

A course is shown when it has a subscription or a delivery to show. Everything else is as of today.

## What is counted

- **Lessons taught** are teachers' taught marks ([Deliveries](./deliveries.md)). The date is the day
  the lesson was marked, which can be later than the day it was taught.
- **Total lessons** are those a teacher can mark today: ACTIVE, in an ACTIVE module, for students or
  teachers only. A lesson archived after it was taught stays in both numbers of that delivery, so two
  deliveries of one course can have different totals.
- The school's totals add up its deliveries, so a lesson taught to two deliveries counts twice.
- **Courses** are counted once each, by today's subscription, so a renewed course is not also "ended".
- **Students and teachers** of the school are active accounts. Students of a delivery are active
  enrollments; its teachers are current and have an active account.

## Needs attention

Same rules and limits as the admin dashboard ([Dashboard](./dashboard.md)), shared in
`config/app-constants.ts`: a subscription that ends within 30 days without a renewal from the next day,
or ended in the last 60 days; and, once a subscription is 7 days old, no active delivery, or a delivery
without a teacher or students. It lists both when a delivery misses both. It ignores the period.

## Queries

The number of queries is fixed. It reads all deliveries of the school without paging, because a report
is complete by nature and a school has few. `test/e2e/school-report.e2e-spec.ts` checks this, the
dates, the totals and school isolation.
