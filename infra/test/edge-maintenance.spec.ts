import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import {
  MAINTENANCE_BYPASS,
  MAINTENANCE_KEY,
  parseMaintenanceArgs,
  spaRewriteSource,
} from '../lib/maintenance.js';

const TOKEN = 'secret-token';
const apiSource = readFileSync(new URL('../lib/edge/api-maintenance.js', import.meta.url), 'utf8');

interface EdgeResult {
  uri?: string;
  statusCode?: number;
  headers?: Record<string, { value: string }>;
  cookies?: Record<string, { value: string; attributes: string }>;
  body?: { data: string };
}

interface EdgeRequest {
  uri: string;
  cookie?: string;
  linkToken?: string;
}

/** Runs a CloudFront function. `flag` is the stored value; undefined = no flag, as when maintenance is off. */
async function runEdge(
  source: string,
  request: EdgeRequest,
  flag: string | undefined,
): Promise<EdgeResult> {
  const param = (value: string | undefined) =>
    value === undefined ? {} : { [MAINTENANCE_BYPASS]: { value } };
  const event = {
    request: {
      uri: request.uri,
      cookies: param(request.cookie),
      querystring: param(request.linkToken),
    },
  };
  const cf = {
    kvs: () => ({
      get: (key: string) =>
        key === MAINTENANCE_KEY && flag !== undefined
          ? Promise.resolve(flag)
          : Promise.reject(new Error('KeyNotFound')),
    }),
  };
  const script = source.replace("import cf from 'cloudfront';", '');
  const result: unknown = await runInNewContext(`${script}\nhandler(event);`, { event, cf });
  return JSON.parse(JSON.stringify(result)) as EdgeResult;
}

const flag = (endsAt: number | null = null) => JSON.stringify({ endsAt, bypassToken: TOKEN });

describe('page function', () => {
  const page = (request: EdgeRequest, stored?: string) =>
    runEdge(spaRewriteSource(), request, stored);

  it('fits the 10 KB limit for CloudFront function code', () => {
    expect(Buffer.byteLength(spaRewriteSource())).toBeLessThanOrEqual(10_000);
  });

  it('loads nothing else, so it works with S3 and the API down', () => {
    expect(spaRewriteSource()).not.toMatch(/src=|url\(|<link/);
  });

  it.each([undefined, 'not json', 'null'])('serves the app when the flag is %s', async (stored) => {
    expect((await page({ uri: '/admin/schools' }, stored)).uri).toBe('/index.html');
  });

  it('answers pages with an uncached 503 page without a timer', async () => {
    const result = await page({ uri: '/admin/schools' }, flag());
    expect(result.statusCode).toBe(503);
    expect(result.headers?.['cache-control']?.value).toBe('no-store');
    expect(result.body?.data).toContain('{"endsAt":null,"remainingSeconds":null}');
    expect(result.body?.data).not.toContain(TOKEN);
  });

  it('sends the time left, and 0 once it has passed', async () => {
    const running = await page({ uri: '/' }, flag(Date.now() + 90 * 60_000));
    const seconds = Number(/"remainingSeconds":(\d+)/.exec(running.body!.data)?.[1]);
    expect(seconds).toBeGreaterThan(5390);
    expect(seconds).toBeLessThanOrEqual(5400);

    const late = await page({ uri: '/' }, flag(Date.now() - 1000));
    expect(late.statusCode).toBe(503);
    expect(late.body?.data).toContain('"remainingSeconds":0}');
  });

  // The page script is squeezed by text replacement, which a careless comment or string could break.
  it('sends a working script: counts down, then says it is late, and checks for the site', async () => {
    const { body } = await page({ uri: '/' }, flag(Date.now() + 90 * 60_000));
    const script = /<script>(.*)<\/script>/.exec(body!.data)![1]!;
    const elements: Record<string, { hidden?: boolean; textContent?: string; innerHTML?: string }> =
      { timer: {}, left: {}, by: {}, message: {} };
    const timers: Array<{ run: () => void; ms: number }> = [];
    let now = Date.now();
    class FakeDate extends Date {
      static override now = () => now;
    }
    runInNewContext(script, {
      Date: FakeDate,
      document: { getElementById: (id: string) => elements[id] },
      setInterval: (run: () => void, ms: number) => timers.push({ run, ms }),
      clearInterval: () => undefined,
    });

    expect(elements.timer?.hidden).toBe(false);
    expect(elements.left?.innerHTML).toMatch(
      /01<\/b>hours.*(30<\/b>min.*00|29<\/b>min.*59)<\/b>sec/,
    );
    expect(elements.by?.textContent).toMatch(/^Expected by .+ IST$/);
    expect(timers.map(({ ms }) => ms)).toEqual([1000, 60_000]);

    now += 91 * 60_000;
    timers[0]!.run();
    expect(elements.timer?.hidden).toBe(true);
    expect(elements.message?.textContent).toContain('longer than planned');
  });

  it('keeps serving files, which open tabs still load', async () => {
    expect((await page({ uri: '/assets/app-1a2b.js' }, flag())).uri).toBe('/assets/app-1a2b.js');
  });

  it('turns the bypass link into a cookie that lets the holder in', async () => {
    const link = await page({ uri: '/', linkToken: TOKEN }, flag());
    expect(link.statusCode).toBe(302);
    expect(link.headers?.location?.value).toBe('/');
    const cookie = link.cookies?.[MAINTENANCE_BYPASS];
    expect(cookie?.attributes).toContain('HttpOnly');
    expect((await page({ uri: '/login', cookie: cookie!.value }, flag())).uri).toBe('/index.html');
  });

  it('refuses a wrong token, and any token when the flag has none', async () => {
    expect((await page({ uri: '/', linkToken: 'old' }, flag())).statusCode).toBe(503);
    expect((await page({ uri: '/', cookie: 'old' }, flag())).statusCode).toBe(503);
    expect((await page({ uri: '/', cookie: 'undefined' }, '{}')).statusCode).toBe(503);
  });
});

// These tests run in Node, which accepts more than CloudFront's engine. There, one `await` inside a call's
// arguments stops the whole function, and with it every page and API request.
it.each([
  ['page', spaRewriteSource()],
  ['API', apiSource],
])('%s function has no await inside parentheses', (_name, source) => {
  const code = source.replace(/^\s*\/\/.*$/gm, '');
  expect(code).not.toMatch(/[(,]\s*await\b/);
});

describe('API function', () => {
  const api = (request: EdgeRequest, stored?: string) => runEdge(apiSource, request, stored);
  const uri = '/api/v1/auth/me';

  it.each([undefined, 'not json'])('passes calls through when the flag is %s', async (stored) => {
    expect((await api({ uri }, stored)).uri).toBe(uri);
  });

  it('answers 503 MAINTENANCE in the API error format', async () => {
    const result = await api({ uri }, flag());
    expect(result.statusCode).toBe(503);
    expect(JSON.parse(result.body!.data)).toEqual({
      statusCode: 503,
      code: 'MAINTENANCE',
      message: expect.any(String),
    });
  });

  it('lets only the right bypass cookie through', async () => {
    expect((await api({ uri, cookie: TOKEN }, flag())).uri).toBe(uri);
    expect((await api({ uri, cookie: 'old' }, flag())).statusCode).toBe(503);
  });
});

describe('infra:maintenance arguments', () => {
  it('accepts on, on with a duration, off and status', () => {
    expect(parseMaintenanceArgs(['on'])).toEqual({ action: 'on', durationMinutes: null });
    expect(parseMaintenanceArgs(['on', '--for', '90m'])).toMatchObject({ durationMinutes: 90 });
    expect(parseMaintenanceArgs(['on', '--for', '2h'])).toMatchObject({ durationMinutes: 120 });
    expect(parseMaintenanceArgs(['off'])).toEqual({ action: 'off' });
    expect(parseMaintenanceArgs(['status'])).toEqual({ action: 'status' });
  });

  it.each([[[]], [['of']], [['on', '--for']], [['on', '--for', '90']], [['on', '--for', '0m']]])(
    'rejects %j',
    (args) => {
      expect(() => parseMaintenanceArgs(args)).toThrow('Usage');
    },
  );

  it('rejects more than 24 hours', () => {
    expect(() => parseMaintenanceArgs(['on', '--for', '25h'])).toThrow('24h');
  });
});
