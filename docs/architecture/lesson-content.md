# Lesson content

This page defines the lesson-content read and save contract; use it when changing block validation,
authoring, or learning content responses.

Lesson content is an ordered list of blocks. Each block has a client-generated UUID `id`, a
`type`, and a type-specific `content` object. Asset-backed blocks also have an `assetId`. The
examples below show the block shape; UUIDs are shortened only for readability.

```json
{
  "id": "uuid",
  "type": "RICH_TEXT",
  "content": { "format": "tiptap", "doc": { "type": "doc", "content": [] } }
}
```

```json
{
  "id": "uuid",
  "type": "ACCORDION",
  "content": { "title": "More", "body": { "format": "tiptap", "doc": { "type": "doc" } } }
}
```

```json
{
  "id": "uuid",
  "type": "IMAGE",
  "assetId": "uuid",
  "content": { "alt": "A diagram", "caption": "Overview" }
}
```

```json
{ "id": "uuid", "type": "VIDEO", "assetId": "uuid", "content": { "caption": "Introduction" } }
```

```json
{ "id": "uuid", "type": "PDF", "assetId": "uuid", "content": { "caption": "Handout" } }
```

```json
{
  "id": "uuid",
  "type": "TWO_COLUMN",
  "content": {},
  "columns": [
    null,
    {
      "id": "uuid",
      "type": "RICH_TEXT",
      "content": { "format": "tiptap", "doc": { "type": "doc" } }
    }
  ]
}
```

`columns` is exactly two entries; each is `null` or one non-layout block. Layouts cannot be nested.

Optional display options (a missing option keeps the original look; other values fail with
`INVALID_CONTENT`):

| Block        | Field     | Values                             |
| ------------ | --------- | ---------------------------------- |
| `IMAGE`      | `size`    | `small`, `medium`, `full`          |
| `VIDEO`      | `size`    | `small`, `medium`, `full`          |
| `TWO_COLUMN` | `gap`     | `none`, `small`, `medium`, `large` |
| `TWO_COLUMN` | `split`   | `50-50`, `33-67`, `67-33`          |
| `ACCORDION`  | `variant` | `default`, `hint`                  |

Asset IDs are top-level block fields. Supported blocks are `RICH_TEXT`, `ACCORDION`, `IMAGE`,
`VIDEO`, `PDF`, and `TWO_COLUMN`; PPTX is not accepted. Titles, alt text, and captions are trimmed;
empty optional alt text and captions are omitted. Text, titles, alt text, and captions must not
contain a NUL character (`\u0000`), which PostgreSQL `jsonb` cannot store; the save returns
`INVALID_CHARACTER` with the field path.

## Reading content

`GET /lessons/:id/content` returns the complete save-shaped tree together with its version and an
asset side table:

This is the platform-admin builder read. It returns content regardless of lesson status or audience.
Teacher and student delivery reads use the gated endpoint described below.

```json
{
  "version": 0,
  "blocks": [],
  "assets": {
    "asset-uuid": {
      "id": "asset-uuid",
      "type": "IMAGE",
      "title": "Diagram",
      "status": "ACTIVE",
      "file": {
        "status": "READY",
        "mimeType": "image/png",
        "sizeBytes": 1024,
        "originalFilename": "diagram.png",
        "lastError": null
      }
    }
  }
}
```

`blocks` is save-shaped and can be sent back unchanged. `assets` is keyed by referenced asset ID
and contains metadata/current file state, not URLs or storage identifiers. Keep this side table
separate from editable blocks; request temporary URLs from the asset-access endpoint when needed.
Render rich-text `text` as text, never executable HTML. `version` is the concurrency token.

## Reading content as a student or teacher

`GET /learning/deliveries/:id/lessons/:lessonId/content` requires `learning.read` and an active
delivery access. Students need an active enrollment and a released STUDENT lesson. Assigned teachers
can read ACTIVE or ARCHIVED STUDENT and TEACHER_ONLY lessons, whether released or not. DRAFT lessons
are hidden from both roles.

The response includes the block tree and only `{ id, type, title, mimeType }` asset summaries. It
omits lesson status, audience, position, release metadata, version and timestamps, plus asset file,
processing, storage, and size details. A referenced asset without a READY file remains in the tree
and has a summary with `mimeType: null`.

### Video playback handoff

The authorized asset-access endpoints return an HLS playlist URL with
`mimeType: application/vnd.apple.mpegurl` for a READY video and set the three scoped CloudFront
signed cookies. Use hls.js where needed and native HLS on Safari; same-origin requests send the
cookies automatically. Request access again when switching videos or after `expiresAt`. The
watermark overlay uses the response's `viewer` fields and is frontend-only. The admin upload flow
must show `PROCESSING` and refresh until the file becomes `READY`, or show `FAILED` with
`lastError`. Playback works only on the deployed CloudFront domain; frontend playback is not
implemented here.

## Saving content

`PUT /lessons/:id/content` replaces the complete lesson tree. Send the latest version with all
blocks, including their stable client-generated IDs:

```json
{
  "expectedVersion": 3,
  "blocks": [
    {
      "id": "uuid",
      "type": "RICH_TEXT",
      "content": { "format": "tiptap", "doc": { "type": "doc", "content": [] } }
    }
  ]
}
```

The response has the same `{ version, blocks, assets }` shape as the read endpoint. A changed save
replaces the full tree and increments `version`; omitted blocks are deleted and re-sent IDs are
preserved when blocks move. An unchanged normalized tree is a no-op and does not increment the
version, even if its `expectedVersion` is stale.

Send a nonnegative integer `expectedVersion` and a `blocks` array; unknown request fields are
rejected. Serialize saves in the frontend. On `409 VERSION_CONFLICT`, reload and re-apply the edit
before saving. Retrying an identical successful request is safe.

New references require an ACTIVE asset, a READY file, and the matching asset type. Existing
references may remain after archival or loss of the READY file; type mismatches are still invalid.
Assets may be shared by blocks and lessons.

The JSON request body limit is 1 MB. All failed saves leave the blocks and version unchanged.
See [API error codes](../api/error-codes.md) for the oversized-body response contract.

## Rich-text whitelist

- **Format:** only `{ format: "tiptap", doc: ... }` is supported. Rules live in
  `rich-text/tiptap-whitelist.ts`; anything not listed there is rejected.
- **Nodes:** paragraph, heading (level 1-3), bullet/ordered list (start >= 1), list item,
  blockquote, code block (language <= 30 `[a-z0-9+#-]` chars), horizontal rule, text, hard break,
  callout, checklist (`taskList`/`taskItem`), and table (`table`, `tableRow`, `tableHeader`,
  `tableCell`). Callouts, checklists and tables are allowed only at the top level of a document.
- **Structure:** lists, list items, blockquotes, callouts, checklists, tables, rows and cells must
  not be empty. List items, blockquotes, callouts and table cells hold paragraphs and lists; task
  items hold paragraphs.
- **Callout:** `variant` is required: `note`, `tip`, `warning` or `objective`.
- **Checklist:** `taskItem.checked` is an optional boolean set by the author. It is display-only;
  student ticks are not stored.
- **Table:** no merged cells (`colspan`/`rowspan` must be 1) and no stored column widths. Size is
  bounded by the node and character limits.
- **Marks:** bold, italic, underline, strike, code, link (`href` required), superscript, subscript
  (not both on the same text), highlight and `textStyle` (text color). Duplicate marks are
  de-duplicated.
- **Colors:** stored as palette names, never CSS values. Highlight `color`: `yellow`, `green`,
  `pink`. Text color (`textStyle.color`): `gray`, `red`, `orange`, `green`, `blue`. Both require
  `color`, except that a `textStyle` with no non-null attributes is dropped, since it has no effect. The renderer maps names to theme styles. Removing a name later makes lessons that use it
  fail on their next save, so retire names with a data migration.
- **Attributes:** null attributes and TipTap link `target`, `rel`, `class` are dropped; other
  attributes fail. Paragraph/heading `textAlign` is left, center, right, or justify.
- **Links:** absolute `http:`, `https:`, or `mailto:` URLs, no whitespace/control characters, max
  2,000 characters. Relative URLs and other protocols fail.

Text is preserved exactly as text, including strings that look like HTML. Rendering must treat it
as text, not executable markup.

## Limits and errors

| Limit                                                 | Maximum           |
| ----------------------------------------------------- | ----------------- |
| Blocks in the whole lesson, including column children | 100               |
| Accordion title                                       | 200 characters    |
| Image alt text or caption; video/PDF caption          | 300 characters    |
| Text in one rich-text document                        | 50,000 characters |
| Nodes in one rich-text document (including `doc`)     | 5,000             |
| Rich-text nesting depth (including `doc`)             | 20                |
| Link URL                                              | 2,000 characters  |
| Returned validation issues                            | 50                |

See [API error codes](../api/error-codes.md) for lesson-content issue codes and the API error envelope.

Block and asset IDs must be UUIDs. Block IDs must be unique across the request and cannot belong to
another lesson; the same lesson may retain IDs across saves. Asset IDs can be shared by blocks.

## Adding a block type

1. Add its Prisma `BlockType` enum value through a migration and a definition under
   `block-definitions/`; register it in `registry.ts` and declare any required `AssetType`.
2. Add validator/unit and HTTP tests for its shape, invalid fields, and asset rules.
3. Add the frontend renderer for the documented response/save shape.
