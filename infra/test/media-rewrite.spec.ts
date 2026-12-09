import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

interface RewriteEvent {
  request: { uri: string };
}

interface RewriteResponse {
  statusCode?: number;
}

function rewriteUri(uri: string): { requestUri: string; response?: RewriteResponse } {
  const event: RewriteEvent = { request: { uri } };
  const context = { event };
  const source = readFileSync(new URL('../lib/edge/media-rewrite.js', import.meta.url), 'utf8');
  const result = runInNewContext(`${source}\nhandler(event);`, context);
  const response =
    typeof result === 'object' && result !== null && 'statusCode' in result
      ? (result as RewriteResponse)
      : undefined;
  return { requestUri: context.event.request.uri, response };
}

describe('media rewrite function', () => {
  it('strips /media from a valid HLS path', () => {
    const result = rewriteUri(
      '/media/9a3e6e31-d413-4caa-9516-9bd5f079fa27/7ce68f72-2c40-47dd-a265-4bd0ce1eac31/hls/master.m3u8',
    );

    expect(result.requestUri).toBe(
      '/9a3e6e31-d413-4caa-9516-9bd5f079fa27/7ce68f72-2c40-47dd-a265-4bd0ce1eac31/hls/master.m3u8',
    );
    expect(result.response).toBeUndefined();
  });

  it.each([
    '/media/9a3e6e31-d413-4caa-9516-9bd5f079fa27/7ce68f72-2c40-47dd-a265-4bd0ce1eac31/hls/../original/test.bin',
    '/media//9a3e6e31-d413-4caa-9516-9bd5f079fa27/7ce68f72-2c40-47dd-a265-4bd0ce1eac31/hls/master.m3u8',
    '/media/9a3e6e31-d413-4caa-9516-9bd5f079fa27/7ce68f72-2c40-47dd-a265-4bd0ce1eac31/hls%2Fmaster.m3u8',
    '/media/9A3E6E31-D413-4CAA-9516-9BD5F079FA27/7ce68f72-2c40-47dd-a265-4bd0ce1eac31/hls/master.m3u8',
    '/media/9a3e6e31-d413-4caa-9516-9bd5f079fa27/7ce68f72-2c40-47dd-a265-4bd0ce1eac31/HLS/master.m3u8',
    '/media/9a3e6e31-d413-4caa-9516-9bd5f079fa27/7ce68f72-2c40-47dd-a265-4bd0ce1eac31/original/test.bin',
  ])('returns 403 for disallowed path %s', (uri) => {
    expect(rewriteUri(uri).response?.statusCode).toBe(403);
  });
});
