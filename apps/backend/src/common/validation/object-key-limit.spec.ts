import { hasWideObject, MAX_KEYS_PER_OBJECT } from './object-key-limit.js';

const objectWith = (keys: number) =>
  Object.fromEntries(Array.from({ length: keys }, (_, index) => [`k${index}`, 0]));

describe('hasWideObject', () => {
  it('allows an object at the limit and rejects one key more, at any depth', () => {
    const atLimit = objectWith(MAX_KEYS_PER_OBJECT);
    const overLimit = objectWith(MAX_KEYS_PER_OBJECT + 1);
    expect(hasWideObject(atLimit)).toBe(false);
    expect(hasWideObject({ a: [{ b: atLimit }] })).toBe(false);
    expect(hasWideObject(overLimit)).toBe(true);
    expect(hasWideObject({ a: [{ b: overLimit }] })).toBe(true);
  });

  it('does not count array elements as keys', () => {
    expect(hasWideObject({ blocks: Array.from({ length: 5_000 }, () => ({ id: 1 })) })).toBe(false);
  });

  it('accepts a missing or primitive body', () => {
    for (const body of [undefined, null, '', 'text', 0]) {
      expect(hasWideObject(body)).toBe(false);
    }
  });

  it('handles a deeply nested body without overflowing the stack', () => {
    expect(hasWideObject(JSON.parse('['.repeat(5_000) + ']'.repeat(5_000)))).toBe(false);
    let nested: unknown = 0;
    for (let depth = 0; depth < 200_000; depth += 1) {
      nested = [nested];
    }
    expect(hasWideObject(nested)).toBe(false);
  });
});
