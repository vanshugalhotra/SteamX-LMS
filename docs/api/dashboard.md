# Admin dashboard

## Admin summary

`GET /api/v1/dashboard/admin/summary` returns four platform-wide KPI counts and requires the
`dashboard.admin` permission, granted to the platform admin role.

```json
{
  "schoolsWithValidSubscription": 4,
  "validSubscriptions": 7,
  "activeTeachers": 12,
  "activeStudents": 48
}
```

- A valid subscription has an inclusive start/end date range covering the database
  `business_today()` date and belongs to an active school.
- A school is counted once even when it has multiple valid subscriptions.
- Active teacher and student counts require an active user, the matching role and user type, and an
  active school. Platform staff are excluded.
