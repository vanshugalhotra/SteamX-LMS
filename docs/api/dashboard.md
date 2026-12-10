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

## Admin needs attention

`GET /api/v1/dashboard/admin/attention` requires the `dashboard.admin` permission. It returns
up to 20 items per list, with `total` reflecting the full result count:

- `expiringSubscriptions`: valid subscriptions ending within the next 30 days, inclusive.
- `recentlyExpired`: the latest subscription for each school-course pair that expired within the
  last 60 days.
- `setupIncomplete`: valid subscriptions started more than 7 days ago that have no active delivery,
  an active delivery without an active teacher, or an active delivery without active students.
- `deliveryCapReached`: valid subscriptions with their active delivery limit reached.
- `problemAssets`: assets whose latest file failed or has been processing past the configured
  `VIDEO_PROCESSING_TIMEOUT_MINUTES`.
- `storageCleanup`: pending cleanup queue count and the oldest pending queue timestamp.

School-scoped lists exclude inactive schools. Asset and storage cleanup lists are platform-wide.
Subscription dates use `business_today()` in the database; asset processing timeout uses typed
application configuration.
