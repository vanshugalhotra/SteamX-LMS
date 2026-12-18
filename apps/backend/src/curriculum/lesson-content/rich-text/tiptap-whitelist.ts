// Allowed TipTap structure for lesson rich text; anything not listed here is rejected on save.
// The rest of the module is editor-agnostic; switching editors means adding another format here.

/** How one attribute value is checked. Null values are dropped before these rules run. */
export type AttributeRule =
  | { kind: 'oneOf'; values: ReadonlySet<string> }
  | { kind: 'integer'; min: number; max: number }
  | { kind: 'boolean' }
  | { kind: 'pattern'; pattern: RegExp; maxLength: number };

type AttributeRules = Readonly<Record<string, AttributeRule>>;

export type NodeRule = {
  /** Node types allowed directly inside this node; empty for leaves, which cannot carry content. */
  children: readonly string[];
  attributes?: AttributeRules;
  requiredAttributes?: readonly string[];
  /** The node must have at least one child (lists, tables, callouts). */
  requiresContent?: boolean;
  /** Children are plain text without marks (code blocks). */
  textOnly?: boolean;
};

export type MarkRule = {
  attributes?: AttributeRules;
  requiredAttributes?: readonly string[];
  /** Marks that cannot be applied to the same text. */
  excludes?: readonly string[];
  /** A mark with no non-null attributes has no effect and is dropped instead of rejected. */
  dropWhenEmpty?: boolean;
};

// Colors are stored as palette names, never CSS values: the renderer maps names to theme styles,
// so content cannot inject CSS and a palette change does not touch stored lessons.
export const TEXT_COLORS = new Set(['gray', 'red', 'orange', 'green', 'blue']);
export const HIGHLIGHT_COLORS = new Set(['yellow', 'green', 'pink']);
export const CALLOUT_VARIANTS = new Set(['note', 'tip', 'warning', 'objective']);
export const TEXT_ALIGNMENTS = new Set(['left', 'center', 'right', 'justify']);

// TipTap sends these link attributes by default; they are dropped and the renderer sets its own.
export const DROPPED_LINK_ATTRIBUTES = new Set(['target', 'rel', 'class']);

const INLINE = ['text', 'hardBreak'];
const SIMPLE_BLOCKS = ['paragraph', 'bulletList', 'orderedList'];
const TEXT_ALIGN: AttributeRule = { kind: 'oneOf', values: TEXT_ALIGNMENTS };
// Cells are always 1x1: merged cells are not supported.
const SINGLE_SPAN: AttributeRule = { kind: 'integer', min: 1, max: 1 };
const TABLE_CELL: NodeRule = {
  children: SIMPLE_BLOCKS,
  attributes: { colspan: SINGLE_SPAN, rowspan: SINGLE_SPAN },
  requiresContent: true,
};

/** The root node; it is not in NODE_RULES, so a nested `doc` is rejected as unsupported. */
export const DOC_RULE: NodeRule = {
  children: [
    ...SIMPLE_BLOCKS,
    'heading',
    'blockquote',
    'codeBlock',
    'horizontalRule',
    'callout',
    'taskList',
    'table',
  ],
};

export const NODE_RULES: Readonly<Record<string, NodeRule>> = {
  paragraph: { children: INLINE, attributes: { textAlign: TEXT_ALIGN } },
  heading: {
    children: INLINE,
    attributes: { level: { kind: 'integer', min: 1, max: 3 }, textAlign: TEXT_ALIGN },
    requiredAttributes: ['level'],
  },
  bulletList: { children: ['listItem'], requiresContent: true },
  orderedList: {
    children: ['listItem'],
    attributes: { start: { kind: 'integer', min: 1, max: Number.MAX_SAFE_INTEGER } },
    requiresContent: true,
  },
  listItem: { children: SIMPLE_BLOCKS, requiresContent: true },
  blockquote: { children: SIMPLE_BLOCKS, requiresContent: true },
  codeBlock: {
    children: ['text'],
    attributes: { language: { kind: 'pattern', pattern: /^[a-z0-9+#-]*$/u, maxLength: 30 } },
    textOnly: true,
  },
  callout: {
    children: SIMPLE_BLOCKS,
    attributes: { variant: { kind: 'oneOf', values: CALLOUT_VARIANTS } },
    requiredAttributes: ['variant'],
    requiresContent: true,
  },
  // Checklists are display-only: `checked` is set by the author, not by students.
  taskList: { children: ['taskItem'], requiresContent: true },
  taskItem: {
    children: ['paragraph'],
    attributes: { checked: { kind: 'boolean' } },
    requiresContent: true,
  },
  table: { children: ['tableRow'], requiresContent: true },
  tableRow: { children: ['tableHeader', 'tableCell'], requiresContent: true },
  tableHeader: TABLE_CELL,
  tableCell: TABLE_CELL,
  horizontalRule: { children: [] },
  hardBreak: { children: [] },
  text: { children: [] },
};

/** Link attributes are validated separately because `href` needs URL checks. */
export const MARK_RULES: Readonly<Record<string, MarkRule>> = {
  bold: {},
  italic: {},
  underline: {},
  strike: {},
  code: {},
  link: {},
  superscript: { excludes: ['subscript'] },
  subscript: { excludes: ['superscript'] },
  highlight: {
    attributes: { color: { kind: 'oneOf', values: HIGHLIGHT_COLORS } },
    requiredAttributes: ['color'],
  },
  // TipTap stores text color on its `textStyle` mark and can leave it behind with only null
  // attributes after the color is removed, so an empty one is dropped rather than failing the save.
  textStyle: {
    attributes: { color: { kind: 'oneOf', values: TEXT_COLORS } },
    requiredAttributes: ['color'],
    dropWhenEmpty: true,
  },
};

/** Looks up a rule by an untrusted type name without matching inherited keys like `constructor`. */
export function findRule<T>(rules: Readonly<Record<string, T>>, type: string): T | undefined {
  return Object.hasOwn(rules, type) ? rules[type] : undefined;
}
