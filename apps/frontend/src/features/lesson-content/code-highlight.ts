// Colours code-block text with decorations, so the stored document stays plain text.
// A small tokenizer is enough for the classroom languages we offer; it is not a full parser.
import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

type Token = [from: number, to: number, className: string];

const KEYWORDS: Partial<Record<string, ReadonlySet<string>>> = {
  python: new Set(
    'and as assert break class continue def del elif else except False finally for from global if import in is lambda None not or pass raise return True try while with yield'.split(
      ' ',
    ),
  ),
  cpp: new Set(
    'auto bool break case char class const continue default delete do double else enum false float for if int long new nullptr private public return short signed sizeof static struct switch this true unsigned void volatile while HIGH LOW INPUT OUTPUT'.split(
      ' ',
    ),
  ),
  javascript: new Set(
    'async await break case catch class const continue default delete do else export extends false finally for from function if import in instanceof let new null of return switch this throw true try typeof undefined var void while yield'.split(
      ' ',
    ),
  ),
  java: new Set(
    'abstract boolean break byte case catch char class continue default do double else extends false final finally float for if implements import int interface long new null package private protected public return short static super switch this throw true try void while'.split(
      ' ',
    ),
  ),
};

function htmlTokens(source: string): Token[] {
  const tokens: Token[] = [];
  const pattern = /(<!--[\s\S]*?-->)|<\/?([\w-]+)([^>]*?)\/?>/g;
  for (const match of source.matchAll(pattern)) {
    const start = match.index;
    if (match[1]) {
      tokens.push([start, start + match[1].length, 'hc']);
      continue;
    }
    const tagStart = start + match[0].indexOf(match[2]);
    tokens.push([tagStart, tagStart + match[2].length, 'hk']);
    const attributesStart = tagStart + match[2].length;
    for (const attribute of match[3].matchAll(/([\w-]+)(=)("[^"]*"|'[^']*')/g)) {
      const nameStart = attributesStart + attribute.index;
      tokens.push([nameStart, nameStart + attribute[1].length, 'hf']);
      const valueStart = nameStart + attribute[1].length + 1;
      tokens.push([valueStart, valueStart + attribute[3].length, 'hs']);
    }
  }
  return tokens;
}

/** Comment, string, number and keyword/function ranges for one code block. */
export function highlightTokens(source: string, language: string): Token[] {
  if (language === 'html') return htmlTokens(source);
  const keywords = KEYWORDS[language];
  if (!keywords) return [];
  const comment =
    language === 'python' ? String.raw`#[^\n]*` : String.raw`\/\/[^\n]*|\/\*[\s\S]*?\*\/`;
  const pattern = new RegExp(
    String.raw`(${comment})|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\x60[^\x60]*\x60)|(\b\d+(?:\.\d+)?\b)|(#?[A-Za-z_]\w*)(\s*\()?`,
    'g',
  );
  const tokens: Token[] = [];
  for (const match of source.matchAll(pattern)) {
    const [whole, , , , word = '', call] = match;
    const start = match.index;
    // A function call also matched its "(", which is not coloured.
    const end = start + (call ? word.length : whole.length);
    if (match[1]) tokens.push([start, end, 'hc']);
    else if (match[2]) tokens.push([start, end, 'hs']);
    else if (match[3]) tokens.push([start, end, 'hn']);
    else if (word) {
      if (keywords.has(word) || (language === 'cpp' && word.startsWith('#'))) {
        tokens.push([start, end, 'hk']);
      } else if (call) {
        tokens.push([start, end, 'hf']);
      }
    }
  }
  return tokens;
}

function buildDecorations(doc: ProseMirrorNode) {
  const decorations: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== 'codeBlock') return true;
    const language = typeof node.attrs.language === 'string' ? node.attrs.language : '';
    for (const [from, to, className] of highlightTokens(node.textContent, language)) {
      decorations.push(Decoration.inline(pos + 1 + from, pos + 1 + to, { class: className }));
    }
    return false;
  });
  return DecorationSet.create(doc, decorations);
}

const key = new PluginKey<DecorationSet>('lessonCodeHighlight');

export const CodeHighlight = Extension.create({
  name: 'lessonCodeHighlight',
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key,
        state: {
          init: (_, state) => buildDecorations(state.doc),
          apply: (tr, previous) => (tr.docChanged ? buildDecorations(tr.doc) : previous),
        },
        props: {
          decorations: (state) => key.getState(state),
        },
      }),
    ];
  },
});
