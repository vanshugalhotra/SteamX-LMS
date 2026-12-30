# SteamX LMS: Design Guide

Read this before changing any screen. It is the reference for how the LMS looks and behaves. Tokens live in `apps/frontend/src/index.css`; if you change a value there, change it here too.

## 1. Feel

- Professional, cheerful, trustworthy, calm: a well-run school, not a startup landing page.
- Users: admins (few, desktop, want density), teachers (daily, task-focused, want speed), students (many, often under 18, need clarity and encouragement).
- Cheer comes from spacing, friendly copy and small progress moments, not loud colour.

**Never use:** gradients on surfaces or buttons, glass or blur, glow, neon, emoji as icons, pill buttons everywhere, heavy or stacked shadows, marketing-style hero blocks inside the app, placeholder copy ("Lorem ipsum", "Item 1", "Test").

**Approved exceptions:** the page banner (section 5) and `FormAccentBar`, the thin logo-colour gradient line on top of form cards. Don't add others. Earned stars on the course page's progress bar may have a soft, still glow.

**Sign-in and Change password only:** `AuthLayout` puts an illustrated, animated scene with a soft gradient behind the form. It must stop moving for people who ask their device for reduced motion. Don't use it, or its look, inside the app.

**Logo:** always use the `Logo` component. It shows the client's own artwork with only the white background removed. Don't redraw, recolour, stretch or animate it. The wordmark is navy, so never put it on a dark background.

## 2. Colour

Use tokens only. No hex values outside `index.css`.

| Token                                   | Value                             | Use                                                                             |
| --------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------- |
| `primary`                               | `#0057d1`                         | Main action, links, focus ring, selected state                                  |
| `primary-dark`                          | `#0a3f8f`                         | Hover/pressed, text on `primary-tint`                                           |
| `primary-tint`                          | `#e6effc`                         | Selected rows, active nav item                                                  |
| `secondary`                             | `#0b1b33`                         | Wordmark navy. Brand surfaces, and the `brand` button on coloured header panels |
| `accent` / `accent-ink` / `accent-tint` | `#c85a15` / `#a34a12` / `#fdf0e6` | Progress and completion moments only                                            |

**Student page background:** `canvas` `#f8f5f4`, a warm off-white, behind every student page. Cards, the sidebar and the top bar stay white. Admin and teacher pages keep `neutral-50`.

**Neutrals (cool, navy-tinted):** 50 `#f7f8fa` (page background), 100 `#eff1f5` (muted fill, hover), 200 `#e2e6ec` (borders), 300 `#cbd2db` (button borders), 400 `#8a94a3` (input borders), 500 `#5f6b7d` (muted text, placeholders), 600 `#4b5565` (secondary text), 700 `#364152`, 800 `#1f2937` (body text), 900 `#0f1b2d` (headings). Cards are white. Never use pure black text.

**Semantic:** solid for icons, borders and filled buttons; ink for text on tint; tint for backgrounds.

| Tone    | Solid                                          | Ink       | Tint      |
| ------- | ---------------------------------------------- | --------- | --------- |
| Success | `#1a7f50`                                      | `#13643d` | `#e8f5ee` |
| Warning | `#b27a00` (icons and borders only, never text) | `#7d5600` | `#fdf5dc` |
| Danger  | `#c92a3a`                                      | `#9e1c2b` | `#fdecee` |
| Info    | `#2b7a94`                                      | `#075c7a` | `#e5f5fa` |

**Category colours** tell courses, avatars and asset types apart. They never signal status, except on the student course card and the tabs of the student Assignments page (section 5). Scales are `coral-*`, `teal-*`, `yellow-*`, `magenta-*` (50 to 900); the bases (500) are `#f07a4a`, `#12a594`, `#f2b705`, `#e05aad`. Put `neutral-900` text on a 500, never white. Prefer the 50 to 200 tints for large areas. The `logo-*` tokens are the raw logo colours, for small icons and `FormAccentBar` only.

**Rules**

- One primary action per screen.
- Status is never colour alone: pair it with text or an icon.
- Badges and notices use tints, not solid fills.
- Contrast: body text at least 4.5:1, large text and control borders at least 3:1. Every token above meets this for its stated use.
- Legacy names (`gray-*`, `brand-navy`, `brand-chip`, `brand-line`, `ink`…) are aliases kept for old pages. Don't use them in new code.

## 3. Typography

- **Fonts:** Inter for body and UI (`font-sans`, the default); Poppins 600 for headings (`font-heading`, applied to `h1` to `h4` automatically).
- **Sizes:** `text-xs` 12, `text-sm` 14 (UI default), `text-base` 16 (student reading content and inputs on phones), `text-lg` 18, `text-xl` 24, `text-2xl` 32. Don't use `text-3xl` or larger, or arbitrary sizes like `text-[13px]`.
- **Weights:** 400 body, 500 labels and buttons, 600 headings. No bold everywhere.
- **Line height and length:** 1.5 for body, 1.25 for headings. Keep lines to about 70 characters.
- **Case:** sentence case everywhere ("Add student"). No ALL CAPS.

## 4. Spacing, shape, elevation

- **Spacing (px):** 4, 8, 12, 16, 24, 32, 48, 64.
- **Radius:** `rounded-lg` (8px) for cards, inputs and buttons; `rounded-sm` (4px) for badges; `rounded-full` only for avatars, switches and buttons inside the page banner.
- **Borders:** 1px `border-border` (`neutral-200`). Prefer borders to shadows.
- **Shadows:** `shadow-sm` is a faint card lift. `shadow-overlay` is only for modals, menus and toasts.
- **Card:** white, 1px border, 8px corners, 16px padding on phones and 24px from tablet up. Use `Card`, or `cardClass` on a section, form or list item.
- **Max widths:** 1200px for lists and detail pages (student pages: 1360px), 720px for forms and reading content.

## 5. Layout

- **App shell:** left sidebar (icons on tablet, drawer on phone) and a top bar with the user menu.
  - Admin: Dashboard, Schools, Users, Courses, Assets, Subscriptions, Deliveries.
  - Teacher: Dashboard, My classes, Assignments, Grading.
  - Student: Dashboard, My courses, Assignments, Grades.
- **Page header:** breadcrumb (on detail and form pages), title, an optional "i" button with things to know (`PageTips`), an optional one-line description, and one primary action.
- **Back:** a borderless arrow at the start of the breadcrumb row, never in the portal header. It returns to the last page with its filters, or to the parent after a direct link. Main pages have none. `Breadcrumb` includes it.
- **Page banner:** the page header on main admin and teacher pages. A `teal-500` panel with a coral and a yellow circle on the right, `neutral-900` text, and a navy rounded button. Use `ListPageHeader` on list pages with an add button and `BrandBackdrop` elsewhere; don't build new banner styles.
- **School card (admin Schools page):** `SchoolDirectoryCard`. The cover is `SchoolIllustration`, a small school building with the school code on a white label. Each school has one of eight colours (`school-palettes.ts`): the four category colours plus `blue`, `purple`, `red` and `green`, which are for school screens only. The colour comes from the school id, so it stays the same after sorting or filtering, and the location and contact icons use its tint. An inactive school is grey without its flag; the badge says so too.
- **School page:** `SchoolBanner` replaces the teal page banner here. It is the school card's cover at full width, with the building on the right (under the text below 1280px). The icon tiles on the page use the same school tint. Each count is a white card with its sidebar icon on a circle in the school tint and a blue "View …" row at the bottom; a zero is grey.
- **School form:** the live preview is the school card itself (`SchoolCardContent`), so it always matches the list. The form is one white card without `FormAccentBar`; each `FormSection` has an icon tile in the school tint. Delete actions are not here: they sit in one danger zone at the bottom of the school page.
- **Sidebar account (admin and teacher):** one compact row with name, role and Sign out; only the Sign out icon when the sidebar is collapsed.
- **Student pages:** shared classes live in `features/student/components/student-styles.ts`. Use them instead of styling a page by hand.
  - `StudentLayout` sets the background, the page padding (16, 24, then 32px) and the 1360px width. The top bar is solid white with a bottom border.
  - Page title: 24px at every screen size. Section title: 18px. Card title: 16px (course card: 18px from 640px up).
  - Spacing: 24px between page blocks, 16px between cards in a grid, 12px between list rows.
  - Welcome banner (dashboard only): a `teal-500` panel with the student picture on the right, hidden on phones, and one next step in a white box.
  - Course card: always `StudentCourseCard`, inside `StudentCourseCards` (dashboard and Courses page). The coloured header holds the thumbnail (a progress ring on a white disc, the same size on every card), status badge, title (at most three lines), class and year; it is always 160px tall on phones and 176px from 640px up. Below it: description, lessons done, work to do, then a footer with the next step. The grid (`courseGridClass`) shows at most three cards per row, and fewer where a card would be under 288px wide.
  - Course card colours say where the student is, and the header and ring always share one: `yellow` not started, `coral` in progress, `teal` all released lessons done, neutral nothing to open (no lessons yet, or access ended). The badge always names the stage. With nothing to open, an icon replaces the ring. Besides that, `primary` is what to click and `danger` is late work. Only the "Up next" card has a `primary` button, the others use `secondary`.
  - Grades page: one plain table per course (`StudentGradeResults`) with every assignment: Assignment, Status, Teacher feedback, Grade, Score. Graded work comes first, latest on top, then submitted work, then work to do. Nothing is cut short or hidden behind a button. The last row is Total average, on `teal-100`, and stays in view while scrolling. Below 1024px each row puts title, grade and score on one line and the rest under it. Grades are always in `heading` colour, never coloured by how good they are.
  - Course page: `StudentCourseBanner` has the teal, coral and yellow of the admin banner, with the circles in the same place. Here they drift slowly behind the text (`animate-drift`), and stay still for people who ask their device for reduced motion. No other banner moves. Title, class and year and description are on the left; the next lesson and its button are on the right (below on smaller screens). The button is translucent white (`bg-white/85`) with `coral-700` text, because `coral-500` text on white is too faint to read. Across the bottom is `StudentStarProgress`: a `coral-500` bar with a star per lesson, or per module above 10 lessons, and a bigger one at the end. A star is white until the bar reaches it, then `yellow-500` with a soft glow. Below the banner are the assignments, then `StudentLearningOutline` without a heading: just the modules and lessons.
  - Assignment rows (Assignments, course and lesson pages): `StudentDueDate` on the left shows the due date as a calendar page (`DateTile`, shared with the top bar). The month is on `secondary`, or on `danger` when the work is overdue; the badge and text say so too. Work without a due date gets a clipboard icon of the same size.
  - Assignments page: the status filters are the divider tabs of a school binder, above one white panel. To do is `yellow`, Submitted `coral`, Graded `teal` and All neutral. Closed tabs use the 100 tint (200 on hover). The open tab is taller, uses the 500 (neutral: 300) and runs into a band of the same colour, with one sentence about the list. The band is a thin strip when there is nothing to say. All text on them is `neutral-900`. On phones the four tabs share the width, with the count above the name.
  - Assignments page list: rows sit in labelled groups. To do is split into Overdue, Next 7 days, Later and No due date; All is split by status. A badge shows only when the tab or group label doesn't already say the status. Grades are 18px Poppins in `heading` colour, never green or red.
  - Robot track (To do tab only, `StudentRobot`): a line-following robot on a `secondary` line, with a branch to each date (`danger` when overdue) and a finish flag at the end. The robot is `teal-500` with `coral-500` ears, `secondary` face and wheels, and `yellow` eyes. It parks at the first assignment, drives to the row under the mouse or keyboard focus, and its lamp turns `yellow-500` there. With nothing to do, it drives to an `accent` flag and spins once. Each movement runs once and takes under a second (`animate-robot-*`). For people who ask their device for reduced motion, nothing animates. It is decorative and hidden from screen readers, so never use it alone to say something. Don't use it on other pages.
  - Buttons: the main action is `primary` blue with white text, never coral (except the course page banner button). A selected filter tab uses `primary-tint` with a `primary` border (except the binder tabs of the Assignments page).
- **Templates:**
  - List: header, search, filters, table, pagination.
  - Detail: header, summary, tabs or sections.
  - Form: `FormPageLayout`, single column.
- **Responsive:** design for 360, 768 and 1280px. Teacher and student screens must fully work on a phone. Admin screens are desktop-first but must not break on a phone.
- **Touch targets:** at least 44px on teacher and student screens.

## 6. Components

Use the shared components; don't restyle them per page. If a page needs something new, add it to the shared set first.

- **`components/ui/`:**
  - Actions: `Button` (`default` primary, `secondary`, `ghost`, `danger`, `dangerOutline`, `brand` navy for header panels; `loading` prop, which blocks clicks but keeps the focus), `ButtonLink`, `CopyButton`, `ActionMenu` (dropdown; a line separates dangerous actions, `group` adds a titled section, `trigger="floating"` is the round button for card covers), `Tooltip`, `PageTips` (the "i" button beside a page title).
  - Form controls: `Input`, `Textarea`, `Select`, `PasswordInput`, `NewPasswordInput`, `Checkbox` (`choice.tsx`), `Switch`, `SegmentedControl`, `AsyncSelect`, `FormField`. `AsyncSelect` has a clear button; pass `initialLabel` when its value can come from the URL or a saved record.
  - Data and status: `Table` (sortable, selectable, dense), `DataTable` (responsive card list; `getRowLink` makes the whole row open the record), `Pagination`, `Badge`, `StatusBadge`, `AvatarInitial`, `Progress`, `StatsCard`, `Card`.
  - Feedback: `Alert`, `Toaster` (call `toast.*` from `sonner`, and `toastError` for a failed request), `Modal`, `ConfirmDialog` (`tone="danger"` for destructive actions), `EmptyState`, `RecordError` (edit and detail pages: not found, or failed to load), `ErrorState` (a failed load, with Retry when it can help; a failed refetch keeps the loaded data, see `getLoadError`), `ActionError` (a failed save, near the form or button), `Skeleton`, `Spinner`.
  - Navigation: `Tabs`, `Breadcrumb`, `BackLink`.
- **`components/form/`:** `FormPageLayout`, `FormSection`, `FormRenderer` (config-driven fields), `FormActions` (sticky save bar), `FormAccentBar` (logo-colour line on top of a form card), `UnsavedChangesGuard`.
- **`components/list/`:** `ListPageHeader`, `SearchBox` and `ListToolbar` (status chips), `SortSelect`, `ListResults` (dims stale results, pagination), `ListError`, `ListEmptyState`, `DirectoryList`.
- **Icons:** Lucide only, stroke width 1.75, 16 or 20px.
- **Focus:** 2px `primary` ring on every interactive element. Tab order follows reading order.

## 7. Forms

- One column on phones, a 6-column grid from tablet up (`width: 'full' | 'half' | 'third'` in field config).
- **Label:** above the field. A red `*` marks required fields (`required` prop). Help text goes under the label (`help` prop). Errors go under the field, in plain words that say how to fix the problem.
- **Inputs:** 44px tall; read-only fields have a grey fill; disabled fields are dimmed.
- **Validation:** on blur (`mode: 'onTouched'`). Keep the user's input after a server error.
- **Save bar:** `FormActions` sticks to the bottom. Cancel sits left of the main action; the main action names what it does and shows "Saving…" while busy.
- **After saving:** an edit stays on the page, shows a toast and resets the form to the saved values. A create goes on to its next step.
- **Leaving:** render `<UnsavedChangesGuard when={isDirty && !isSubmitting} />` in every form page. It covers links, Back, Cancel, refresh and closing the tab.

## 8. Behaviour

- **List pages:**
  - Search beside the filters, relevant filters and a sensible default sort. The header always keeps the portal-wide search.
  - Search, filters, sort and page live in the URL (`useUrlListParams`), so refresh, Back and shared links restore them. Done for admin and My deliveries; the other teacher lists still use `useListParams`.
  - Result count and pagination.
  - Loading skeleton.
  - Two empty states: "No X yet" with the add button, and "No X match your filters" with Clear filters.
  - The whole row or card opens the record.
  - Error state with a Retry button.
- **Dangerous actions:** delete, deactivate, revoke and remove use a confirm dialog that names the thing and says what will happen.
- **Things to know:** show each one once, where the user needs it, in at most two sentences.
  - Can't be changed later, or easy to get wrong: `help` under the field.
  - Hides work, affects others or can't be undone: the confirm dialog.
  - A risk that is real right now: a warning `Alert`, with a button that fixes it when there is one.
  - Refused by the system: an error that says what to do next.
  - Good to know, but not needed to do the task: `PageTips`, at most four per page. Never use it alone for something that can lose work.
- **Focus:** when the focused control disappears (remove, move, close), move the focus to the nearest related control.
- **Sensitive results:** a new account or a password reset is shown once, with a copy button and a "this will not be shown again" note.
- **Feedback:** every action gets a toast or an inline message. No silent success or failure.
- **Errors:** texts come from `lib/api-errors.ts`; never show codes, stack traces or backend messages. Show the request ID in small text, only for unexpected errors.
- **Copy buttons:** on IDs, SteamX IDs and credentials.
- **Dates:** friendly form, with the full date on hover.
- **Status words:** always Active, Inactive, Draft, Archived, Published or Expired, each with one badge style (`StatusBadge`).
- **By role:**
  - Students: warm and uncluttered, with a clear next step ("Continue lesson 3"), visible progress, and a small completion moment. Never show scores in a way that shames.
  - Teachers: common tasks (enroll, grade, reset password) within two or three clicks. Remember their last filters.
  - Admins: density, bulk actions, and quick filters ("Inactive", "Expiring soon").

## 9. Working on the UI

1. Change tokens first, then shared components, then pages.
2. No hard-coded colour, radius, spacing or font size in pages.
3. Check changed screens at 360, 768 and 1280px.
4. Don't change backend behaviour while polishing the UI; list API needs separately.
5. If a change affects the look, update this guide in the same PR.
