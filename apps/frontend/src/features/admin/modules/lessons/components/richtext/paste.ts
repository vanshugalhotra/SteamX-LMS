// Cleans pasted rich text so it can be saved: the server rejects a whole lesson for one
// unsupported value. Node structure is already limited by the editor schema.
import { Fragment, Slice, type Mark, type Node } from '@tiptap/pm/model';
import { CALLOUT_VARIANTS } from '@/components/lesson-content/content-options';
import { normalizeLinkUrl } from './link';
import { HIGHLIGHT_SWATCHES, TEXT_COLOR_SWATCHES } from './toolbar-config';

function cleanMark(mark: Mark): Mark | null {
  const { type, attrs } = mark;
  if (type.name === 'link') {
    // Relative and #anchor addresses point into the page they were copied from.
    const href =
      typeof attrs.href === 'string' && /^(https?|mailto):/i.test(attrs.href)
        ? normalizeLinkUrl(attrs.href)
        : null;
    return href ? type.create({ href }) : null;
  }
  if (type.name === 'textStyle') {
    return Object.hasOwn(TEXT_COLOR_SWATCHES, String(attrs.color)) ? mark : null;
  }
  if (type.name === 'highlight') {
    return Object.hasOwn(HIGHLIGHT_SWATCHES, String(attrs.color))
      ? mark
      : type.create({ color: 'yellow' });
  }
  return mark;
}

function cleanAttributes(node: Node): Node['attrs'] {
  const { attrs } = node;
  switch (node.type.name) {
    case 'orderedList': {
      const start = Number(attrs.start);
      return { ...attrs, type: null, start: Number.isInteger(start) && start > 0 ? start : 1 };
    }
    case 'tableCell':
    case 'tableHeader':
      // Merged cells are not supported; the table plugin fills the gaps this leaves.
      return { ...attrs, colspan: 1, rowspan: 1, colwidth: null };
    case 'codeBlock': {
      const language = typeof attrs.language === 'string' ? attrs.language.toLowerCase() : '';
      return { ...attrs, language: /^[a-z0-9+#-]{1,30}$/.test(language) ? language : null };
    }
    case 'callout':
      return CALLOUT_VARIANTS.some((variant) => variant === attrs.variant)
        ? attrs
        : { ...attrs, variant: 'note' };
    default:
      return attrs;
  }
}

function cleanFragment(fragment: Fragment): Fragment {
  const nodes: Node[] = [];
  fragment.forEach((node) => {
    const marks = node.marks.flatMap((mark) => cleanMark(mark) ?? []);
    nodes.push(
      node.isText
        ? node.mark(marks)
        : node.type.create(cleanAttributes(node), cleanFragment(node.content), marks),
    );
  });
  return Fragment.fromArray(nodes);
}

export const cleanPasted = (slice: Slice) =>
  new Slice(cleanFragment(slice.content), slice.openStart, slice.openEnd);
