# SteamX LMS: Design Guide

Read this before changing any screen. It holds the theme and the rules that apply everywhere. For how one page looks, read its code.

## Feel

Professional, cheerful, trustworthy, calm: a well-run school, not a startup landing page. Cheer comes from spacing, friendly copy, soft category colours and small illustrations, not from loud effects.

- **Students** (many, often under 18): warm and uncluttered, one clear next step. Never show scores in a way that shames.
- **Teachers** (daily): common tasks within two or three clicks.
- **Admins** (few, desktop): dense, quick to scan and filter.

**Never:** gradients on surfaces or buttons, glass, blur, glow, neon, emoji as icons, heavy shadows, ALL CAPS, placeholder copy. The sign-in scene and a few existing brand touches are exceptions; don't copy them elsewhere.

**Logo:** always the `Logo` component, on a light background. Never redraw, recolour, stretch or animate it. The one exception is its quarter turn on hover in a collapsed sidebar.

## Colour

Tokens live in `apps/frontend/src/index.css`, the only file with colour values. Use token classes, never hex.

| Token                                  | Use                                                                     |
| -------------------------------------- | ----------------------------------------------------------------------- |
| `primary`, `-dark`, `-tint`            | Main action, links, focus, selected state                               |
| `secondary`                            | Brand navy; `brand` buttons on coloured panels                          |
| `accent`, `-ink`, `-tint`              | Progress and completion moments only                                    |
| `neutral-50` to `900`                  | Page 50, borders 200, muted text 500 to 600, body 800, headings 900     |
| `canvas`                               | Page background of the student portal                                   |
| `success`, `warning`, `danger`, `info` | Status. Solid for icons and borders, `-ink` for text on `-tint`         |
| `coral`, `teal`, `yellow`, `magenta`   | Category colours that tell things apart. 50 to 200 tints on large areas |

- One primary action per screen.
- Status is never colour alone: add text or an icon.
- Text on a category 500 is `neutral-900`, never white. `warning` solid is never text.
- Contrast: text at least 4.5:1, large text and control borders at least 3:1.
- `gray-*`, `brand-*` and `ink` are old aliases. Don't use them in new code.

## Type, spacing and shape

- Inter for body and UI, Poppins 600 for headings (`h1` to `h4` get it automatically). Weights: 400 body, 500 labels, 600 headings.
- Sizes: only `text-xs` to `text-2xl` (12, 14, 16, 18, 24, 32px). UI text is 14px. Sentence case.
- Spacing: 4, 8, 12, 16, 24, 32, 48, 64px.
- Radius: 8px (`rounded-lg`), badges 4px (`rounded-sm`), `rounded-full` for avatars, switches and small round or banner buttons.
- Cards are white with a 1px border. Prefer borders to shadows; `shadow-overlay` is only for modals, menus and toasts.
- Icons: Lucide, stroke 1.75, 16 or 20px. `PortalIcon` for the main sections.

## Components

Look in `components/ui`, `components/form` and `components/list` first, and in `student-styles.ts` for student pages. Reuse, don't restyle per page. If something is missing, add it to the shared set.

## Behaviour

- **States:** every list and page has loading (skeleton), empty (with a next step) and error (with Retry) states. Every action gives a toast or an inline message.
- **Lists:** search, filters, sort and page live in the URL. The whole row or card opens the record.
- **Forms:** label above, help under the label, error under the field. Validate on blur, keep input after an error, warn about unsaved changes.
- **Dangerous actions:** a confirm dialog that names the thing and says what will happen. Keep them away from everyday actions.
- **Warnings:** say each one once, where it is needed: field help, confirm dialog, or `Alert` for a risk that is real now. `PageTips` is only for nice-to-know.
- **Errors:** plain words from `lib/api-errors.ts` that say what to do next. Never codes or backend messages.
- **Secrets:** a new password is shown once, with a copy button and a note that it won't be shown again.
- **Status words:** Active, Inactive, Draft, Archived, Published, Expired, always with `StatusBadge` colours.

## Accessibility and screens

- Check 360, 768 and 1280px. Student and teacher screens fully work on a phone, with 44px touch targets. Admin screens are desktop-first but must not break.
- Visible focus ring on every control. When a focused control disappears, move the focus to the nearest related one.
- Motion is short, answers a user action where possible, and stops for `prefers-reduced-motion`.

## Keeping this file short

Update it only when the theme or a rule for every screen changes. No page layouts or component lists here.
