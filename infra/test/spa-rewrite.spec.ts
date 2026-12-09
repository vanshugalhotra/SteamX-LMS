import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

interface RewriteEvent {
  request: { uri: string };
}

function rewriteUri(uri: string): { uri: string; statusCode?: number } {
  const event: RewriteEvent = { request: { uri } };
  const context = { event };
  const source = readFileSync(new URL('../lib/edge/spa-rewrite.js', import.meta.url), 'utf8');
  const result = runInNewContext(`${source}\nhandler(event);`, context) as
    { statusCode?: number } | undefined;
  return { uri: context.event.request.uri, statusCode: result?.statusCode };
}

describe('SPA rewrite function', () => {
  it.each([
    ['/', '/index.html'],
    ['/admin/schools', '/index.html'],
    ['/a/b.c/d', '/index.html'],
    ['/assets/app-1a2b.js', '/assets/app-1a2b.js'],
    ['/favicon.ico', '/favicon.ico'],
  ])('rewrites %s to %s', (uri, expectedUri) => {
    expect(rewriteUri(uri).uri).toBe(expectedUri);
  });

  it.each(['/Media/asset/file/hls/index.m3u8', '/media%2Fasset/file/hls/index.m3u8'])(
    'rejects malformed media aliases %s',
    (uri) => {
      expect(rewriteUri(uri).statusCode).toBe(403);
    },
  );
});
