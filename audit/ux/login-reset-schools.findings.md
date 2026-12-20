# UX Review Findings: Login, Forced Password Change & Schools

> **Review mode notice:** No browser automation tool (`chrome_devtools` MCP / Playwright) was available in this session, so the UI could not be clicked through live in Chrome. Every UI finding below is **from code, not seen live**. API behavior marked **verified live API** was probed read-only against the locally running backend (`http://localhost:3333`) with the seeded dev database (`STEAMX-ADMIN` / `NORTH` / `SOUTH`). No code, config, or database records were modified.

**Scope reviewed:** Login page (`/login`), Forced Password Change (`/change-password` when `mustChangePassword = true`), and Schools pages (`/steamx/admin/schools`, `/steamx/admin/schools/new`, `/steamx/admin/schools/:id/edit`).

---


4. **Add a confirmation dialog + impact summary before deactivating a school** — Flipping a school to `INACTIVE` immediately blocks every teacher and student on their next request, with no modal confirmation or count of affected users/deliveries/subscriptions.
5. **Show school counts and subscription health on Schools cards** — Admins cannot tell from `/steamx/admin/schools` how many students, teachers, classes, deliveries, or active/expiring subscriptions a school has, or whether it is safe to deactivate/delete.
6. **Persist search, filter, and page in the URL (and add clear/reset + sort)** — Refreshing, sharing a link, or clicking Edit → Back resets every list back to page 1 / All / empty search.
7. **Expand school search beyond `name` and `code` (and add location/subscription filters)** — Searching `Portland` returns `0` results even though `Portland, Oregon` is printed right on the card. **(Verified live API + code)**
8. **Warn about unsaved changes when leaving Add/Edit School (including clicking the side Directory)** — The app already has a `useUnsavedChanges` hook for lessons, yet clicking any school in the side `SchoolDirectory`, Cancel, or Back silently discards edits.
9. **Add school-code immutability warning, copy buttons, and post-create next steps** — School code cannot be changed after creation, yet Add School doesn't warn about this; after saving a new school, admins are dropped back to page 1 A–Z (where a "Z" school may not even appear) with no shortcut to add classes, teachers, or subscriptions.
10. **Collapse the 4 parallel `/schools` requests into one response & fix grid pagination** — Every visit to Schools fires 4 requests (`limit=10` plus 3× `limit=1` count calls), risking a scary count-error banner even when the list loads; `10` cards in a 3-column grid also always leaves a single orphan card on row 4.

---

## 2. Page-by-Page Findings

### 2.1 Login Page (`/login`)

| ID | Type | What the user experiences now | Proposed change | User benefit | Impact | Effort | Backend change needed |
| --- | --- | --- | --- | --- | --- | --- | --- |
| L4 | Fix flow | Logged-out users hitting a deep link (e.g. `/steamx/admin/schools/:id/edit`) are redirected to `/login` with no return target, and `getPostLoginPath` always sends them to the dashboard (`apps/frontend/src/features/auth/loaders.ts`, `redirects.ts`). | Preserve safe internal same-origin path in `?next=` (or router state) and navigate there after login (only after passing `mustChangePassword` check and verifying role access). | Admins/teachers clicking bookmarks or shared links land where they intended. | Med | S | no |



### 2.3 Schools Pages (`/steamx/admin/schools`, `/new`, `/:id/edit`)


#### A. Schools List (`/steamx/admin/schools`)

| ID | Type | What the user experiences now | Proposed change | User benefit | Impact | Effort | Backend change needed |
| --- | --- | --- | --- | --- | --- | --- | --- |

| S9 | Improve existing | `SCHOOL_CARD_ACCENTS` assigns `coral`/`yellow`/`magenta` strictly by list `index % 3` (`SchoolsPage.tsx`), so filtering or reordering changes a school's color. | Derive card accent deterministically from `school.id` or `school.code` hash (or keep uniform). | Stable visual recognition across searches and filters. | Low | S | no |

#### B. Add / Edit School (`/steamx/admin/schools/new`, `/steamx/admin/schools/:id/edit`)

| ID | Type | What the user experiences now | Proposed change | User benefit | Impact | Effort | Backend change needed |
| --- | --- | --- | --- | --- | --- | --- | --- |

| S16 | Improve existing | `SchoolDirectory` sidebar (shown beside Add/Edit forms) renders a `SearchBox` with the **`Ctrl K` badge**, even though pressing `Ctrl+K` on `/new` or `/edit` focuses the global `PortalSearch` in the header instead (`AdminHeader.tsx`, `SearchBox`). | Pass `shortcut={false}` to `SchoolDirectory`'s `SearchBox` (and consider hiding or collapsing `SchoolDirectory` on Add School / mobile screens where it pushes scroll length down). | Fixes a broken shortcut promise and trims mobile scroll clutter. | Med | S | no |
| S17 | Improve existing | `SchoolForm` inputs don't pass `maxLength` (`schools.config.tsx`), show no character counts, and `showError()` only calls `setFocus` for `SCHOOL_CODE_EXISTS` — not for other server `fieldErrors`. `SchoolLivePreview` also displays a `"6 of 6 required fields filled"` progress bar even in Edit mode, and the API's `createdAt` / `updatedAt` timestamps are hidden. | Add `maxLength` + optional counter near limits; focus the first field with a server error; hide the required-field progress bar in Edit mode; show *"Created … · Last updated …"* on Edit. | Better validation feedback and useful audit context on Edit. | Low | S | no |
| S18 | Improve existing | `City`, `State`, and `Country` are plain free-text inputs (`USA`, `US`, `United States` can all be entered), and `School code` on Edit has no copy button. | Consider a Country select/combobox (with common values/free-text fallback) and add a one-click Copy button next to the read-only `School code`. | Cleaner data for future filters and quicker support work. | Low | S | no |
| S19 | Improve existing | Phone number has no format guidance or soft validation (only `max 32` chars). | Accept international formats freely, or gently warn if no digits are present. | Reduces typos like typing a name in the phone field. | Low | S | no |
| S20 | New feature | If two admins edit the same school concurrently, the last save silently overwrites the first (no `updatedAt` conflict check, unlike lesson content which has `VERSION_CONFLICT`). | Optional optimistic concurrency check using `updatedAt` — warn if someone else edited the school since load. | Low probability at 2–30 schools, nice safety net for growing teams. | Low | M | yes |

---

### 2.4 Filters, Search & Sort — Schools List

Derived from `apps/backend/prisma/schema.prisma` (`School` columns + relations: `users`, `classSections`, `subscriptions`, `deliveries`), **not** limited to current backend support.

#### Search Fields

| Field | Schema source | Helpful for | Backend supports today? |
| --- | --- | --- | --- |
| School name | `schools.name` | Primary lookup | **yes** (`q` ILIKE) |
| School code | `schools.code` | Support / exact code lookup | **yes** (`q` ILIKE) |
| City | `schools.city` | Regional ops (e.g. searching `Portland` returns `0` today — verified live) | **no** |
| State / Province | `schools.state` | Regional ops | **no** |
| Postal code | `schools.postal_code` | Exact campus lookup | **no** |
| Country | `schools.country` | Multi-region accounts | **no** |
| Contact name | `schools.contact_name` | Looking up a school by principal/coordinator name | **no** |
| Contact email | `schools.contact_email` | Answering an inbound support email | **no** |
| Contact phone | `schools.contact_phone` | Caller lookup | **no** |

#### Filters

| Filter | Schema / relation source | Values / control | Backend supports today? |
| --- | --- | --- | --- |
| School status | `schools.status` | `All` / `Active` / `Inactive` (segmented control) | **yes** (`status`) |
| Subscription state (derived from dates) | `subscriptions` (`start_date`, `end_date` vs `business_today()`) | `Has active`, `Expiring soon (≤30d)`, `Expired only`, `Upcoming only`, `None` | **no** |
| Course subscribed | `subscriptions.course_id` | Multi-select course picker | **no** |
| Country / State / City | `schools.country`, `state`, `city` | Cascading dropdowns (distinct values in DB) | **no** |
| Has active deliveries | `deliveries` (`status = ACTIVE`) | `Any` / `Yes` / `No` | **no** |
| Setup completeness | `classSections`, `users`, `subscriptions` | `No classes`, `No teachers`, `No students`, `Missing contact info` | **no** |
| Created / updated date range | `schools.created_at`, `updated_at` | From–To date picker (e.g. onboarded this term) | **no** |
| Purge/delete eligibility | `users`, `subscriptions`, `deliveries`, `status` | `Unused (deletable)`, `Purge-eligible` | **no** |

#### Quick / Saved Filter Chips

- **All** (`yes`), **Active** (`yes`), **Inactive** (`yes`)
- **Needs attention** — missing contact email/phone, no classes, or no teachers (`no`)
- **Expiring soon** — at least one subscription ending within 30 days (`no`)
- **No active subscription** — schools with zero active subscriptions (`no`)
- **Recently added** — created in the last 30 days (`no`)

#### Sort Options

- **Current backend:** Hardcoded `name ASC, id ASC`. Passing `?sort=name` returns `400 VALIDATION_ERROR` (*"Sort is not an allowed field."*) — **verified live API**.
- **Proposed default sort:** `Name (A–Z)` (keep stable tie-break on `id`).
- **Additional sorts:**
  - `Name (Z–A)` (`no`)
  - `Code (A–Z)` (`no`)
  - `Newest added` (`created_at DESC`) (`no`)
  - `Recently updated` (`updated_at DESC`) (`no`)
  - `Status (Active first / Inactive first)` (`no`)
  - `City (A–Z)` (`no`)
  - `Soonest subscription expiry` (`no` — high ops value)
  - `Most students / teachers` (`no`)

#### Pagination, Counts, Empty State & Bulk Actions

- **Pagination & result counts:** `Pagination` already shows `Showing X-Y of Z` and `page / pageCount` (`yes`). Add page-size selector (`12 / 24 / 48`) so admins can view all 20–30 schools on one screen when scanning (`no` UI control; backend already supports `limit` up to `100`!).
- **Empty-result messaging:** Echo the active query/filters (*`No schools match "Portland" in Active schools.`*) with a one-click **Clear filters** button, separate from the true zero-schools onboarding state.
- **Bulk actions** (all `no` backend bulk endpoints today, except CSV could be exported client-side or server-side):
  - Export filtered schools list to **CSV** (useful for billing/renewal outreach and contacts)
  - **Copy contact emails** of selected/filtered schools (for outage/renewal announcements)
  - Bulk **Activate / Deactivate** (with strong confirmation listing total users affected)

---

## 3. Cross-Page Patterns (Seen Across Scoped Files & Shared Shell)

1. **Non-persistent list state (`useListParams`)**: `apps/frontend/src/lib/use-list-params.ts` uses plain `useState` across `SchoolsPage`, `SchoolDirectory`, `AdminsPage`, `AssetsPage`, `AssignmentTemplatesPage`, `ClassSectionsPage`, `CoursesPage`, `CredentialResetsPage`, `DeliveriesPage`. Refreshing or going Edit → Back resets search, filter, and page everywhere.
2. **Inert Notifications bell in header**: `<button aria-label="Notifications">` in `apps/frontend/src/features/admin/components/AdminHeader.tsx` has no `onClick` handler or popover — clicks do nothing. Either wire it up (e.g. expiring subscriptions, credential resets, failed assets) or hide it until ready so admins don't think it's broken.
3. **Misleading `Ctrl K` badge on non-header `SearchBox` instances**: `SearchBox` defaults `shortcut={true}` (`apps/frontend/src/components/list/ListToolbar.tsx`), so sidebars/in-page search boxes display `Ctrl K` even though `Ctrl+K` only targets `[data-admin-header-slot] input[type="search"]` or `PortalSearch`.
4. **Error code drift between backend and frontend**: `apps/frontend/src/lib/api-errors.ts` manually mirrors `api-errors.ts` on the backend (`TODO` comment acknowledges this). That drift directly caused the `AUTHENTICATION_FAILED` login bug. Generate or share error codes from one source.
5. **Inconsistent unsaved-changes protection**: `useUnsavedChanges` exists inside `modules/lessons/hooks/`, not as a shared hook for admin forms (`SchoolForm`, etc.).
6. **No shared copy-to-clipboard button / component**: SteamX IDs, school codes, and emails are things admins copy constantly; a tiny reusable copy icon button with `"Copied"` feedback would help across Schools, Users, Credential Resets, and Deliveries.
7. **Generic error handling ignores `getFieldErrors(error)` and non-404 status codes**: Several forms/pages (e.g. `ChangePasswordPage`, `LoginPage`, `SchoolEditPage`) either skip `getFieldErrors(error)` or show a `Retry` button on non-retryable `400` errors.
8. **Missing account menu / self-service password change**: `PortalSidebarAccount` only shows name, role, and `Sign out` — no profile details (like SteamX ID) and no `Change password` action.
9. **Inconsistent destructive/impact confirmations**: `ConfirmDialog` is already a shared component used on courses, deliveries, class sections, and assets — promote a consistent rule that *any* action locking users out (`Deactivate school`, `Deactivate user`) uses `ConfirmDialog` with impact counts.
10. **Inconsistent empty states & missing "Clear filters"**: `DirectoryList` takes a single `emptyMessage` string with no distinction between "no records exist yet" and "no records match your search/filter", and no built-in reset-filters action.

---

## 4. Questions for the Designer or Client

1. **Email login for staff/admins:** Should teachers and platform admins be allowed to sign in with their email address in addition to their SteamX ID, or strictly SteamX ID only? (If SteamX ID only, we should call that out clearly on `/login`.)
2. **Current password during forced reset (`mustChangePassword = true`):** Right after a user logs in with a temporary password, should they still have to re-type `Current password`, or can that field be skipped during the forced first-login flow (reducing friction for young students)?
3. **Self-service password change:** Should students also be allowed to change their own password anytime, or only teachers/admins (while students go through teacher reset)?
4. **School code auto-generation:** Should admins type the school code manually, or should the form suggest one from the school name (with ability to override before saving)?
5. **School deactivation behavior:** Should deactivating a school *only* toggle status with a confirmation warning, or should it also let the admin enter an optional deactivation reason/note shown internally to ops?
6. **School delete/purge access in UI:** Should **Purge school** live in the admin web UI (behind `SCHOOL_PURGE` permission + exact code typing), or stay CLI/API-only for safety?
7. **School detail page vs direct edit:** Given growing workflows (classes, teachers, students, deliveries, subscriptions), should clicking a school open a **School overview** hub (with tabs/counts and an Edit action) instead of going straight to the Edit form?
8. **Country/State inputs:** Are schools strictly in India/US or global? This determines whether to use a fixed Country + State dropdown vs searchable combobox with free-text fallback.

---

## 5. What Could Not Be Tested & Why

- **Live browser rendering, interactions, and responsive viewports (desktop / tablet / phone):** No browser automation tool (`chrome_devtools` MCP / Playwright) was exposed to the browser subagent in this environment. Visual wrapping, horizontal overflow, sticky sidebar scrolling, keyboard Tab focus traps, mobile drawer behavior, toast visibility, and actual DOM focus movement were reviewed **from code only** and must be spot-checked in a real browser.
- **Live `/change-password` flow with `mustChangePassword = true`:** No user in the seeded dev database has `mustChangePassword = true`, and modifying DB records or resetting a seeded user's password was out of scope (reviewing only).
- **Live `POST /schools`, `PATCH /schools/:id`, `PATCH /schools/:id/status`, `DELETE /schools/:id`, `POST /schools/:id/purge`, and `POST /auth/change-password` mutations:** Skipped to avoid mutating the shared local dev database.
- **Live `429` rate-limit UX and `5xx` / offline network failure states:** Not triggered against the live server to avoid tripping throttlers or interrupting the dev server.
- **Live pagination with >10 schools and long-text overflow:** Dev seed contains only 2 schools (`NORTH` and `SOUTH`), both with `null` street address and `null` contact fields, so populated contact/address wrapping and pagination >1 page were inspected from code only.
- **Backend `SCHOOL_PURGE_PERMISSION_REQUIRED` check:** Not probed via API (would require targeting a school with `POST /purge`).
