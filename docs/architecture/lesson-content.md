# Lesson content

A lesson is an ordered list of blocks: `RICH_TEXT`, `ACCORDION`, `IMAGE`, `VIDEO`, `PDF` and
`TWO_COLUMN`. Code: `apps/backend/src/curriculum/lesson-content/`. Swagger types `content` as
free-form, so the block shapes are documented here. The definitions are in `block-definitions/`,
the limits in `validation/limits.ts`, and the rich-text whitelist in `rich-text/tiptap-whitelist.ts`.

## Block shapes

Every block is `{ id, type, content }`. Asset blocks also have a top-level `assetId`.

| `type`       | `assetId` | `content`                                                      | Optional display option (inside `content`)                                     |
| ------------ | --------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `RICH_TEXT`  | no        | `{ format: "tiptap", doc }`                                    |                                                                                |
| `ACCORDION`  | no        | `{ title, body: { format: "tiptap", doc } }`                   | `variant`: `default`, `hint`                                                   |
| `IMAGE`      | yes       | `{ alt?, caption? }`                                           | `size`: `small`, `medium`, `full`                                              |
| `VIDEO`      | yes       | `{ caption? }`                                                 | `size`: `small`, `medium`, `full`                                              |
| `PDF`        | yes       | `{ caption? }`                                                 | `display`: `card` (opens the viewer on demand), `viewer` (inline; the default) |
| `TWO_COLUMN` | no        | `{}`, plus top-level `columns: [block \| null, block \| null]` | `gap`: `none`, `small`, `medium`, `large`; `split`: `50-50`, `33-67`, `67-33`  |

Titles, alt text and captions are trimmed. An empty optional alt text or caption is omitted.

## Shape rules that are easy to miss

- Block ids are client-generated UUIDs. They are stable across saves and owned by one lesson:
  reusing another lesson's block id fails.
- `TWO_COLUMN.columns` always has exactly two entries. Each is `null` or one non-layout block, so
  layouts cannot nest. The database also allows a partly empty layout.
- A missing display option keeps the default look. An unknown value fails with `INVALID_CONTENT`.
- PostgreSQL `jsonb` cannot store NUL (`\u0000`). Text containing it fails with
  `INVALID_CHARACTER`.

## Reads

- `GET /lessons/:id/content` is the admin builder read. It ignores status and audience. It returns
  `{ version, blocks, assets }`, where `blocks` can be sent back unchanged. `assets` is a side table
  of metadata and file state, with no URLs.
- `GET /learning/deliveries/:id/lessons/:lessonId/content` is the gated teacher and student read
  ([Learning](../learning.md)). It returns only `{ id, type, title, mimeType }` per asset. An asset
  with no READY file has `mimeType: null`.
- URLs come only from the asset-access endpoints. Video playback needs the deployed CloudFront
  domain, because the signed cookies are scoped to it.

## Save (`PUT /lessons/:id/content`)

- Replaces the whole tree in one transaction. Omitted blocks are deleted.
- `expectedVersion` is the concurrency token. A stale version gets `409 VERSION_CONFLICT` (with
  `currentVersion`). The client reloads and re-applies the edit.
- A save that normalizes to the current tree is a no-op. The version does not change, even if the
  version sent was stale, so retrying an identical request is safe.
- A new asset reference needs an ACTIVE asset, a READY file and the matching type. An existing
  reference may stay after the asset is archived or loses its READY file.
- A failed save changes nothing. The request body is limited to 1 MB.

## Rich text

- Stored as TipTap JSON (`{ format: "tiptap", doc }`). Anything not in the whitelist is rejected,
  never silently stripped (except null attributes and TipTap's link `target`/`rel`/`class`).
- Text is stored exactly as typed. Renderers must treat it as text, never as HTML.
- Colors are stored as palette names, not CSS. If you remove a palette name, every lesson using it
  fails on its next save. Retire a name with a data migration.
- Checklist `checked` is set by the author and is for display only. Student ticks are not stored.

## Adding a block type

1. Add the `BlockType` enum value in a migration, a definition in `block-definitions/`, and an
   entry in `registry.ts` with any required `AssetType`.
2. Add validator unit tests and HTTP tests for its shape and asset rules.
3. Add the frontend renderer.
