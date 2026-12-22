import { expect, it } from 'vitest';
import { highlightTokens } from './code-highlight';

const pick = (source: string, language: string) =>
  highlightTokens(source, language).map(([from, to, className]) => [
    source.slice(from, to),
    className,
  ]);

it('colours keywords, strings, numbers, calls and comments', () => {
  expect(pick('def go(x): return "hi" # done', 'python')).toEqual([
    ['def', 'hk'],
    ['go', 'hf'],
    ['return', 'hk'],
    ['"hi"', 'hs'],
    ['# done', 'hc'],
  ]);
  expect(pick('float cm = us * 0.0343;', 'cpp')).toEqual([
    ['float', 'hk'],
    ['0.0343', 'hn'],
  ]);
});

it('colours HTML tags and attributes', () => {
  expect(pick('<a href="x">go</a>', 'html')).toEqual([
    ['a', 'hk'],
    ['href', 'hf'],
    ['"x"', 'hs'],
    ['a', 'hk'],
  ]);
});

it('leaves plain text and unknown languages alone', () => {
  expect(highlightTokens('if (x) return 1;', '')).toEqual([]);
  expect(highlightTokens('if (x) return 1;', 'ruby')).toEqual([]);
});
