import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { spaRewriteSource } from '../lib/maintenance.js';

interface RewriteEvent {
  request: { uri: string };
}

async function rewriteUri(uri: string): Promise<{ uri: string; statusCode?: number }> {
  const event: RewriteEvent = { request: { uri } };
  const context = { event };
  // No `cf` in the context: the flag cannot be read, so the site must behave as usual.
  const source = spaRewriteSource().replace("import cf from 'cloudfront';", '');
  const result = (await runInNewContext(`${source}\nhandler(event);`, context)) as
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
  ])('rewrites %s to %s', async (uri, expectedUri) => {
    expect((await rewriteUri(uri)).uri).toBe(expectedUri);
  });

  it.each(['/Media/asset/file/hls/index.m3u8', '/media%2Fasset/file/hls/index.m3u8'])(
    'rejects malformed media aliases %s',
    async (uri) => {
      expect((await rewriteUri(uri)).statusCode).toBe(403);
    },
  );
});
