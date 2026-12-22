# STEAMX LMS: Design Guide

This file is the single source of truth for how the LMS looks and feels. Every screen must follow it.

## 1. Product feel

- **Professional, cheerful, trustworthy, calm.** Think a well-run school, not a startup landing page.
- Users: school admins (few, technical), teachers (daily, task-focused), students (many, many under 18; need clarity and encouragement).
- Cheerfulness comes from warm neutrals, generous spacing, friendly plain-language copy, and small moments of progress and completion. It does not come from loud colour.

**Anti-patterns (never use):**

- AI generic styles
- gradients on surfaces or buttons, glassmorphism, blur, neon, glow
- decorative blobs, floating shapes or illustrations inside the app
- emoji as icons
- everything extra rounded, pill buttons everywhere
- heavy drop shadows, stacked shadows
- centered marketing-style hero blocks inside the app
- more than one accent colour on a screen
- placeholder copy such as "Lorem ipsum", "Item 1", "Test"

## 2. Colour

All colours come from tokens. No hex value may appear outside the theme file.

**Brand (from the logo)**

The logo has two parts: a full-spectrum gradient mark and a near-black navy wordmark. Values below were sampled from the pixels of `steamx-lockup.png`. Blue and cyan cover the largest area of the mark.

| Token                        | Hex                   | Use                                                                                    | Why                                                                                                                                                                                       |
| ---------------------------- | --------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `primary`                    | `#0057d1`             | Main action, links, focus ring, selected                                               | The logo blue, slightly deeper so large buttons don't glare. 6.4:1 on white. Chosen by the owner (2026-12-22) after "too bright" (raw `#0063e9`) and "too light" (muted slate `#2f5d9e`). |
| `primary-dark`               | `#0a3f8f`             | Hover, pressed, text on tint                                                           | 9.9:1 on white, 8.5:1 on `primary-tint`.                                                                                                                                                  |
| `primary-tint`               | `#e6effc`             | Selected rows, active nav item                                                         | Light primary.                                                                                                                                                                            |
| `secondary`                  | `#0b1b33`             | Structure and brand surfaces (sidebar, calendar band, login panel). Never for actions. | Wordmark navy, a touch lifted from `#061222` so it isn't black. White on it is 17:1.                                                                                                      |
| `accent`                     | `#c85a15`             | Progress bars, completion moments                                                      | Logo orange deepened: 4.3:1 on white, 3.4:1 on the `neutral-200` track.                                                                                                                   |
| `accent-ink` / `accent-tint` | `#a34a12` / `#fdf0e6` | Accent badge text and background                                                       | 5.3:1.                                                                                                                                                                                    |

**Logo palette** (`logo-*` tokens: orange `#fe9729`, red `#fc284c`, magenta `#fb38c0`, purple `#5d13d8`, blue `#0063e9`, cyan `#02bcfd`, teal `#02d1b7`, yellow `#fde304`, ink `#061222`). Decorative only: nav icons and category tiles. Most fail text contrast, so never use them for text or actions.

**Category tints** (`coral-*`, `teal-*`, `yellow-*`, `magenta-*`, 50 to 900). Built with `color-mix` from four mid-tone logo hues (deeper than the neon mark, richer than pastel): coral `#f07a4a`, teal `#12a594`, yellow `#f2b705`, magenta `#e05aad`. Use `neutral-900` text on the 500s (5.1:1 or better), not white. They exist to tell courses, avatars and asset types apart, not to signal status. The raw logo neons stay only in `logo-*` for the small nav icons.

**Neutrals (8 steps, warm-leaning grey, not pure grey)**

- Define `neutral-50` to `neutral-900`. Page background `neutral-50`, cards white, borders `neutral-200`, muted text `neutral-500`, body text `neutral-800`, headings `neutral-900`. Never pure black text.
- Values (cool, tinted toward the wordmark navy): 50 `#f7f8fa`, 100 `#eff1f5`, 200 `#e2e6ec`, 300 `#cbd2db`, 400 `#8a94a3`, 500 `#5f6b7d`, 600 `#4b5565`, 700 `#364152`, 800 `#1f2937`, 900 `#0f1b2d`. That is 10 steps, not 8, because pages already use all ten names. Cool, not warm: owner decision, see §10.
- `neutral-400` is tuned to 3.1:1 on white so input borders pass the 3:1 rule for UI parts. `neutral-300` is used for button borders and dashed empty-state borders, where the text already identifies the control.
- Contrast: `neutral-500` 5.4:1 on white and 4.8:1 on `neutral-100`; `neutral-800` 13.8:1; `neutral-900` 16.3:1 on `neutral-50`.

**Semantic (harmonise with the primary, keep them calm)**

- Success, Warning, Danger, Info: each with a solid, a dark text shade, and a light tint background.

| Tone    | Solid     | Ink (text) | Tint (bg) | Notes                                                                         |
| ------- | --------- | ---------- | --------- | ----------------------------------------------------------------------------- |
| Success | `#1a7f50` | `#13643d`  | `#e8f5ee` | Solid 5.0:1, so it can be text (pages use `text-success`). Ink on tint 6.4:1. |
| Warning | `#b27a00` | `#7d5600`  | `#fdf5dc` | Solid is 3.7:1: icons and borders only, never text. Ink on tint 6.0:1.        |
| Danger  | `#c92a3a` | `#9e1c2b`  | `#fdecee` | Solid 5.4:1, carries white text on danger buttons. Ink on tint 6.9:1.         |
| Info    | `#2b7a94` | `#075c7a`  | `#e5f5fa` | Muted teal-blue so it differs from the primary. Solid 4.9:1.                  |

**Colour rules**

- Primary is used for the one main action per screen, links, focus rings and selected states.
- Status is never shown by colour alone: pair it with text or an icon.
- Tints (not solid fills) for badges and notices.

## 3. Typography

- Headings: Poppins . Body and UI text: a quieter sans such as Inter.
- **Confirmed: Inter for body, Poppins for headings.** Both load in the existing single Google Fonts request (same preconnected origin, `display=swap`, so text is never hidden). Inter comes as one variable file covering 400 to 600. Poppins is cut to 600 only, because headings are its only job. Net cost is about 30 KB more WOFF2 (Latin) than the old three Poppins weights, and there is no extra request.
- Tokens: `font-sans` (Inter) is the default. `font-heading` (Poppins) is applied to `h1` to `h4` by the base layer, so pages get it without changes.
- The theme sets Tailwind's `text-xl` to 24px and `text-2xl` to 32px to match this scale. `text-3xl` and larger still exist only because some pages use them; drop them when those pages are migrated.
- Six sizes only: `xs 12`, `sm 14`, `base 16`, `lg 18`, `xl 24`, `2xl 32` (px). Students' reading content uses `base` or larger.
- Weights: 400 body, 500 labels and buttons, 600 headings. No bold-on-everything.
- Line height 1.5 for body, 1.25 for headings. Maximum text line length about 70 characters.
- Sentence case everywhere ("Add student", not "Add Student" or "ADD STUDENT"). No ALL CAPS except tiny table headers if needed.

## 4. Spacing, shape, elevation

- Spacing scale (px): 4, 8, 12, 16, 24, 32, 48, 64. Nothing else.
- One radius: **8px** for cards, inputs, buttons; 4px for small badges; full radius only for avatars.
- Borders: 1px `neutral-200`. Prefer borders to shadows.
- One shadow level, used only for overlays (modals, dropdowns, toasts).
- Page content max width 1200px for lists and detail, 720px for forms and reading content.

## 5. Layout and navigation

- **App shell:** left sidebar (collapsible to icons on tablet, bottom bar or drawer on phone) plus a top bar with user menu. Items per role:
  - Admin: Dashboard, Schools, Users, Courses, Assets, Subscriptions, Deliveries
  - Teacher: Dashboard, My classes (deliveries), Assignments, Grading
  - Student: Dashboard, My courses, Assignments, Grades
- **Page header on every page:** breadcrumb (on detail pages), title, one-line description if useful, and **one primary action** on the right.
- **Three page templates:** List (header, search, filters, table, pagination), Detail (header, summary, tabs or sections), Form (narrow, single column, sticky save bar).
- Responsive: designed for 360, 768 and 1280px. Teacher and student screens must work fully on a phone. Admin screens are desktop-first and must not break on a phone.

## 6. Components (all states required)

Button (primary, secondary, ghost, danger; default, hover, focus, disabled, loading), input, textarea, select, checkbox, radio, switch, form field (label, help, error), table (sortable header, row hover, selected, dense option), card, badge (neutral, success, warning, danger, info), tabs, modal, confirm dialog, toast, alert, empty state, skeleton, pagination, breadcrumb, avatar, progress bar, dropdown menu, tooltip, copy-to-clipboard button.

- Icons: Lucide only, one stroke width (1.75), 16 or 20px.
- Focus ring: 2px primary, visible on every interactive element. Tab order follows reading order.
- Touch targets at least 44px on teacher and student screens.

## 7. UX behaviour rules (apply on every screen)

- **Every list page has:** search, relevant filters, sensible default sort, result count, pagination, loading skeleton, empty state with a next step, error state with a Retry button.
- **Every form has:** inline validation on blur, plain-language errors that say how to fix, the save button disabled while saving, preserved input on error, and a warning on leaving with unsaved changes.
- **Dangerous actions** (delete, deactivate, revoke, remove enrollment) use a confirm dialog that names the thing being affected and what will happen.
- **After creating something sensitive** (a student account, a password reset), show the result once with a copy button and a clear "this will not be shown again" note.
- **Feedback:** every action gives visible feedback (toast or inline). No silent success, no silent failure.
- **Copy buttons** on IDs, SteamX IDs and credentials. Dates shown in a friendly form with the full date on hover.
- **Status wording** is consistent everywhere (Active, Inactive, Draft, Archived, Published, Expired) with one badge style each.
- **Empty states** explain what the page is for and offer the next step ("No students yet. Add your first student").
- **Error messages** never show codes or stack traces, but do show the request ID in small text for support.
- **Students:** warm, encouraging, uncluttered. Clear next step on the dashboard ("Continue lesson 3"), visible progress, a small completion moment when a lesson or assignment is done. No scores shown in a way that shames.
- **Teachers:** speed. Common tasks (enroll, grade, reset password) within two or three clicks. Remember last filters.
- **Admins:** density and control. Bulk actions and quick filters ("Inactive", "Expiring soon", "Needs attention").

## 8. Content and copy

- Plain, friendly, active voice. Address the user as "you". No jargon (say "class" or "delivery" consistently; see glossary in the docs).
- Buttons say what they do ("Add student", "Save changes", "Send for grading"), never "Submit" or "OK" alone.
- Realistic sample data in the gallery and seeds: Indian school and student names, real course titles.

## 9. Process rules for building

1. Update tokens in the theme file, then shared components, then the shell. Only then pages.
2. Build a dev-only **component gallery page** showing every component in every state. Stop and wait for the owner's approval before continuing.
3. Build the three page templates, then migrate pages onto them.
4. Screen order: login and change-password, student, teacher, admin, lesson builder.
5. No hard-coded colour, radius or spacing in any page. If a page needs something new, add it to the gallery first.
6. After each batch, screenshot every changed page at 360, 768 and 1280px, list what looks wrong, fix it, and only then report.
7. Do not change backend behaviour while polishing the UI. List any API need separately.

## 10. Brand decisions log

| Item                        | Decision                                                                                                                                                                                                                                                                      | Reason                                                                                                                                                                                                                                                                                                 |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Primary colour              | `#0057d1`, logo blue slightly deepened                                                                                                                                                                                                                                        | Owner picked "navy + logo blue" from three options. Mirrors the lockup: navy word, colourful mark.                                                                                                                                                                                                     |
| Secondary colour            | `#0b1b33`, wordmark navy                                                                                                                                                                                                                                                      | The logo's second colour. Used for structure, not actions, so there is still one accent per screen.                                                                                                                                                                                                    |
| Accent colour               | `#c85a15` (from logo orange)                                                                                                                                                                                                                                                  | Complement of the blue. Only for progress and completion.                                                                                                                                                                                                                                              |
| Neutral tint (warm or cool) | Cool (navy-tinted)                                                                                                                                                                                                                                                            | **Owner decision, overrides §2's "warm-leaning".** Warm greys clashed with the navy wordmark.                                                                                                                                                                                                          |
| Body font                   | Inter (variable 400 to 600)                                                                                                                                                                                                                                                   | Quieter than Poppins at small sizes; no extra request.                                                                                                                                                                                                                                                 |
| Contrast fixes applied      | Accent deepened to `#c85a15` (3:1 on the track). `neutral-500` set to `#5f6b7d` so muted text passes on `neutral-100`. Magenta tile lightened to `#e05aad` so navy text on it passes (5.1:1). Info uses `#2b7a94`, not logo cyan. Warning solid limited to icons and borders. | Every pair was checked with the WCAG formula.                                                                                                                                                                                                                                                          |
| Old token names             | Kept as aliases (`gray-*`, `brand-navy`, `coral-*`, `brand-chip`…) pointing at new tokens                                                                                                                                                                                     | Pages use them about 1,500 times and pages were out of scope. They now pick up the new palette without edits. New code must use the new names. Some names (`gray-300/500/700/800`, `teal-50`, `coral-50`, `brand-tint`) were used by pages but never defined, so they rendered no colour. They now do. |
| Radius and shadow           | `rounded-md` to `rounded-4xl` all equal 8px. `shadow-2xs` to `shadow-lg` are one barely-there card lift (1px, 4% opacity); `shadow-xl`, `shadow-2xl` and `shadow-overlay` are the overlay shadow.                                                                             | Pages put `shadow-md/lg` on cards; mapping those to the overlay shadow made cards look heavy (owner review).                                                                                                                                                                                           |
| Button variants             | `default`, `secondary`, `ghost`, `danger` (+ `dangerOutline`). Legacy `brand` maps to primary; `outline`, `dark`, `neo`, `coralOutline` map to secondary.                                                                                                                     | Keeps every page compiling. The neo-brutalist offset shadow is gone (heavy shadow anti-pattern).                                                                                                                                                                                                       |
| Status badges               | `StatusBadge`: Active = success, Published = info, Draft = warning, Expired = danger, Inactive and Archived = neutral                                                                                                                                                         | One style per word, everywhere.                                                                                                                                                                                                                                                                        |
| Gallery states              | The theme redefines the `hover` and `focus-visible` variants so they also match `[data-preview~=hover\|focus]`                                                                                                                                                                | Lets the gallery pin those states side by side. Real hover keeps its `(hover: hover)` guard. The attribute is never set outside the gallery.                                                                                                                                                           |
| Dev gallery                 | `/dev/gallery`, registered only when `import.meta.env.DEV`                                                                                                                                                                                                                    | Checked: the production build has no gallery chunk or route.                                                                                                                                                                                                                                           |

## 11. Open questions (Claude adds anything unclear here)

- **Logo spectrum gradient in the app.** The role sidebars still use `bg-spectrum-y` (active marker) and `bg-spectrum-x`, now built from logo colours. The nav icons (`PortalIcon`) use several logo hues. Both break "no gradients" and "one accent per screen", but they are the brand's signature. Keep a small spectrum moment (for example only the logo and login page), or remove it everywhere? The sidebars are page code, so they are untouched for now; the shared nav style already uses solid primary.
- **Category colours on pages.** Pages fill large areas with category 500s (stat cards, course tiles, the class-section preview). The shared `StatsCard` now uses soft tints; the pages themselves will move to tints when migrated. Is that the intended direction?
- **Heading sizes.** With `text-2xl` now 32px, page titles that used `text-2xl` (24px) get bigger. That matches the guide, but some titles may want `text-xl` (24px) when pages are migrated. Please look at a few admin list pages.
- **Primary blue vs info.** Info is a cyan-leaning blue so it differs from the primary, but they are related. Fine, or should info move further away (for example to purple)?
- **Lesson content colours.** `components/lesson-content/lesson-content.css` and the rich-text palette (`--color-rt-*`, `rich-text-extensions.ts`) keep their own hex values. They are stored or rendered lesson colours, so changing them changes existing lessons. Handle this with the lesson builder (last in the screen order)?
- **Two table components.** `DataTable` (responsive card list, used by pages) and the new `Table` primitives (real `<table>`: sort, select, dense). Pick one for the List template, or keep both: cards for phone-first teacher and student lists, `Table` for dense admin lists?
- **`steamx-mark.png` edge.** The file has a noisy, half-transparent fringe around the shape (visible on dark backgrounds). A clean export from the designer would help.

-
