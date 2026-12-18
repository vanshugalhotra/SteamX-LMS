import {
  MAX_ISSUES,
  MAX_LINK_LENGTH,
  MAX_RICH_TEXT_CHARS,
  MAX_RICH_TEXT_DEPTH,
  MAX_RICH_TEXT_NODES,
} from '../validation/limits.js';
import { addIssue, checkNoNulCharacter, isObject } from '../validation/helpers.js';
import type { Issue } from '../validation/types.js';
import {
  DOC_RULE,
  DROPPED_LINK_ATTRIBUTES,
  MARK_RULES,
  NODE_RULES,
  findRule,
  type AttributeRule,
  type MarkRule,
  type NodeRule,
} from './tiptap-whitelist.js';

type RichNode = Record<string, unknown>;
type NodeTask = {
  source: unknown;
  parent: RichNode;
  key: 'content';
  index: number;
  indexPath: string;
  parentRule: NodeRule;
  depth: number;
};

function addInvalid(issues: Issue[], path: string): void {
  addIssue(issues, path, 'INVALID_CONTENT', 'Rich-text content is invalid.');
}

function containsWhitespaceOrControl(value: string): boolean {
  for (const character of value) {
    if (/\s/u.test(character)) return true;
    const code = character.codePointAt(0);
    if (code !== undefined && (code <= 0x1f || (code >= 0x7f && code <= 0x9f))) return true;
  }
  return false;
}

function isValidAttribute(rule: AttributeRule, value: unknown): boolean {
  switch (rule.kind) {
    case 'oneOf':
      return typeof value === 'string' && rule.values.has(value);
    case 'integer':
      return (
        typeof value === 'number' &&
        Number.isInteger(value) &&
        value >= rule.min &&
        value <= rule.max
      );
    case 'boolean':
      return typeof value === 'boolean';
    case 'pattern':
      return (
        typeof value === 'string' && value.length <= rule.maxLength && rule.pattern.test(value)
      );
  }
}

/**
 * Keeps the node or mark attributes its rule allows. Null values are dropped because TipTap
 * sends defaults as null; a required attribute must be present and non-null.
 */
function normalizeAttributes(
  owner: Record<string, unknown>,
  rule: NodeRule | MarkRule,
  path: string,
  issues: Issue[],
  label: 'node' | 'mark',
): Record<string, unknown> | undefined {
  const source = owner.attrs;
  if (source !== undefined && !isObject(source)) {
    addInvalid(issues, `${path}.attrs`);
    return undefined;
  }
  const normalized: Record<string, unknown> = {};
  Object.entries(source ?? {}).forEach(([key, value]) => {
    if (value === null) return;
    const attributeRule = findRule(rule.attributes ?? {}, key);
    if (!attributeRule) {
      addIssue(
        issues,
        `${path}.attrs.${key}`,
        'UNSUPPORTED_ATTRIBUTE',
        `This ${label} attribute is not supported.`,
      );
    } else if (!isValidAttribute(attributeRule, value)) {
      addInvalid(issues, `${path}.attrs.${key}`);
    } else {
      normalized[key] = value;
    }
  });
  rule.requiredAttributes?.forEach((key) => {
    if ((source?.[key] ?? null) === null) addInvalid(issues, `${path}.attrs.${key}`);
  });
  return Object.keys(normalized).length ? normalized : undefined;
}

function normalizeLink(href: unknown, path: string, issues: Issue[]): string | undefined {
  if (
    typeof href !== 'string' ||
    href.length > MAX_LINK_LENGTH ||
    containsWhitespaceOrControl(href)
  ) {
    addIssue(issues, path, 'INVALID_LINK', 'Link must be an absolute http, https, or mailto URL.');
    return undefined;
  }
  try {
    const url = new URL(href);
    if (!['http:', 'https:', 'mailto:'].includes(url.protocol)) {
      addIssue(
        issues,
        path,
        'INVALID_LINK',
        'Link must be an absolute http, https, or mailto URL.',
      );
      return undefined;
    }
  } catch {
    addIssue(issues, path, 'INVALID_LINK', 'Link must be an absolute http, https, or mailto URL.');
    return undefined;
  }
  return href;
}

/** Links keep only a validated `href`; TipTap's default target, rel and class are dropped. */
function normalizeLinkAttributes(
  mark: Record<string, unknown>,
  path: string,
  issues: Issue[],
): Record<string, unknown> | undefined {
  const attrs = mark.attrs;
  if (attrs !== undefined && !isObject(attrs)) {
    addInvalid(issues, `${path}.attrs`);
    return undefined;
  }
  if (!attrs || !Object.hasOwn(attrs, 'href')) {
    addIssue(issues, `${path}.attrs.href`, 'INVALID_LINK', 'Link href is required.');
    return undefined;
  }
  Object.keys(attrs).forEach((key) => {
    if (key === 'href' || DROPPED_LINK_ATTRIBUTES.has(key) || attrs[key] === null) return;
    addIssue(
      issues,
      `${path}.attrs.${key}`,
      'UNSUPPORTED_ATTRIBUTE',
      'This mark attribute is not supported.',
    );
  });
  const href = normalizeLink(attrs.href, `${path}.attrs.href`, issues);
  return href === undefined ? undefined : { href };
}

function hasNoAttributeValues(attrs: unknown): boolean {
  return attrs === undefined || (isObject(attrs) && Object.values(attrs).every((v) => v === null));
}

function normalizeMarks(
  source: unknown,
  path: string,
  issues: Issue[],
): Record<string, unknown>[] | undefined {
  if (!Array.isArray(source)) {
    addInvalid(issues, path);
    return undefined;
  }
  const result: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  source.forEach((mark, index) => {
    const markPath = `${path}[${index}]`;
    if (!isObject(mark) || typeof mark.type !== 'string') {
      addInvalid(issues, markPath);
      return;
    }
    const rule = findRule(MARK_RULES, mark.type);
    if (!rule) {
      addIssue(
        issues,
        `${markPath}.type`,
        'UNSUPPORTED_MARK',
        'This rich-text mark is not supported.',
      );
      return;
    }
    if (rule.dropWhenEmpty && hasNoAttributeValues(mark.attrs)) return;
    Object.keys(mark).forEach((key) => {
      if (key !== 'type' && key !== 'attrs')
        addIssue(issues, `${markPath}.${key}`, 'INVALID_CONTENT', 'Unexpected mark field.');
    });
    const attrs =
      mark.type === 'link'
        ? normalizeLinkAttributes(mark, markPath, issues)
        : normalizeAttributes(mark, rule, markPath, issues, 'mark');
    if (seen.has(mark.type)) return;
    seen.add(mark.type);
    result.push(attrs ? { type: mark.type, attrs } : { type: mark.type });
  });
  const clash = [...seen].some((type) =>
    findRule(MARK_RULES, type)?.excludes?.some((excluded) => seen.has(excluded)),
  );
  if (clash) addInvalid(issues, path);
  return result.length ? result : undefined;
}

export function normalizeRichText(
  input: unknown,
  path: string,
  issues: Issue[],
): Record<string, unknown> {
  if (!isObject(input) || input.format !== 'tiptap' || !isObject(input.doc)) {
    addInvalid(issues, path);
    return {};
  }
  Object.keys(input).forEach((key) => {
    if (!['format', 'doc'].includes(key))
      addIssue(issues, `${path}.${key}`, 'UNKNOWN_FIELD', 'Unknown rich-text field.');
  });

  const doc = input.doc;
  const root: RichNode = { type: 'doc' };
  let nodeCount = 1;
  let textCharacters = 0;
  const queue: NodeTask[] = [];
  if (doc.content !== undefined) {
    if (!Array.isArray(doc.content)) addInvalid(issues, `${path}.doc.content`);
    else {
      root.content = [];
      const maxChildren = MAX_RICH_TEXT_NODES - nodeCount;
      if (doc.content.length > maxChildren) {
        addIssue(
          issues,
          `${path}.doc.content[${maxChildren}]`,
          'TOO_MANY_NODES',
          'Rich text contains too many nodes.',
        );
      }
      for (let index = Math.min(doc.content.length, maxChildren) - 1; index >= 0; index--) {
        queue.push({
          source: doc.content[index],
          parent: root,
          key: 'content',
          index,
          indexPath: `[${index}]`,
          parentRule: DOC_RULE,
          depth: 2,
        });
      }
    }
  }
  Object.keys(doc).forEach((key) => {
    if (!['type', 'content'].includes(key))
      addIssue(issues, `${path}.doc.${key}`, 'INVALID_CONTENT', 'Unexpected document field.');
  });
  if (doc.type !== 'doc') addInvalid(issues, `${path}.doc.type`);

  while (queue.length > 0 && issues.length < MAX_ISSUES) {
    const task = queue.pop();
    if (!task) break;
    const nodePath = `${path}.doc.content${task.indexPath}`;
    // Depth is checked before any child is scheduled, keeping traversal stack-safe.
    if (task.depth > MAX_RICH_TEXT_DEPTH) {
      addIssue(issues, nodePath, 'DEPTH_EXCEEDED', 'Rich-text nesting is too deep.');
      continue;
    }
    nodeCount++;
    if (nodeCount > MAX_RICH_TEXT_NODES) {
      addIssue(issues, nodePath, 'TOO_MANY_NODES', 'Rich text contains too many nodes.');
      break;
    }
    if (!isObject(task.source) || typeof task.source.type !== 'string') {
      addInvalid(issues, nodePath);
      continue;
    }
    const type = task.source.type;
    const rule = findRule(NODE_RULES, type);
    if (!rule) {
      addIssue(
        issues,
        `${nodePath}.type`,
        'UNSUPPORTED_NODE',
        'This rich-text node is not supported.',
      );
      continue;
    }
    if (!task.parentRule.children.includes(type)) {
      addInvalid(issues, nodePath);
      continue;
    }
    const output: RichNode = { type };
    const attrs = normalizeAttributes(task.source, rule, nodePath, issues, 'node');
    if (attrs) output.attrs = attrs;
    const allowedFields = new Set(['type']);
    if (task.source.attrs !== undefined) allowedFields.add('attrs');
    if (type === 'text') {
      allowedFields.add('text');
      if (typeof task.source.text !== 'string' || task.source.text.length === 0) {
        addInvalid(issues, `${nodePath}.text`);
        continue;
      }
      if (!checkNoNulCharacter(task.source.text, `${nodePath}.text`, issues)) continue;
      textCharacters += task.source.text.length;
      if (textCharacters > MAX_RICH_TEXT_CHARS) {
        addIssue(issues, `${nodePath}.text`, 'TOO_LONG', 'Rich text contains too many characters.');
        break;
      }
      output.text = task.source.text;
      if (task.source.marks !== undefined) {
        allowedFields.add('marks');
        if (task.parentRule.textOnly) {
          if (!Array.isArray(task.source.marks) || task.source.marks.length > 0) {
            addInvalid(issues, `${nodePath}.marks`);
          }
        } else {
          const marks = normalizeMarks(task.source.marks, `${nodePath}.marks`, issues);
          if (marks) output.marks = marks;
        }
      }
    } else if (rule.children.length > 0) {
      if (task.source.content !== undefined) {
        allowedFields.add('content');
        if (!Array.isArray(task.source.content)) {
          addInvalid(issues, `${nodePath}.content`);
        } else {
          if (task.source.content.length === 0 && rule.requiresContent) {
            addInvalid(issues, `${nodePath}.content`);
          }
          output.content = [];
          const maxChildren = MAX_RICH_TEXT_NODES - nodeCount - queue.length;
          if (task.source.content.length > maxChildren) {
            addIssue(
              issues,
              `${nodePath}.content[${maxChildren}]`,
              'TOO_MANY_NODES',
              'Rich text contains too many nodes.',
            );
            break;
          }
          for (let index = task.source.content.length - 1; index >= 0; index--) {
            queue.push({
              source: task.source.content[index],
              parent: output,
              key: 'content',
              index,
              indexPath: `${task.indexPath}.content[${index}]`,
              parentRule: rule,
              depth: task.depth + 1,
            });
          }
        }
      } else if (rule.requiresContent) {
        addInvalid(issues, `${nodePath}.content`);
      }
    }
    Object.keys(task.source).forEach((key) => {
      if (!allowedFields.has(key))
        addIssue(
          issues,
          `${nodePath}.${key}`,
          'INVALID_CONTENT',
          'Unexpected rich-text node field.',
        );
    });
    (task.parent[task.key] as RichNode[])[task.index] = output;
  }
  return { format: 'tiptap', doc: root };
}
