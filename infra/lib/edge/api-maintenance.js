// Viewer request for /api/*: answers 503 MAINTENANCE while the flag is set, in the API's own error format.
// Repeats readMaintenance from spa-rewrite.js; CloudFront Functions cannot import files.
import cf from 'cloudfront';

const BYPASS = 'maintenance-bypass';

// Any failure counts as "off": a broken flag must not take the API down.
async function readMaintenance() {
  try {
    return JSON.parse(await cf.kvs().get('maintenance'));
  } catch (error) {
    return null;
  }
}

function hasBypass(request, maintenance) {
  const cookie = request.cookies[BYPASS];
  return Boolean(cookie && cookie.value && cookie.value === maintenance.bypassToken);
}

async function handler(event) {
  const request = event.request;
  const maintenance = await readMaintenance();
  if (!maintenance || hasBypass(request, maintenance)) {
    return request;
  }

  const endsAt = typeof maintenance.endsAt === 'number' ? maintenance.endsAt : null;
  const remainingSeconds =
    endsAt === null ? null : Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
  return {
    statusCode: 503,
    statusDescription: 'Service Unavailable',
    headers: {
      'content-type': { value: 'application/json; charset=utf-8' },
      'cache-control': { value: 'no-store' },
      'retry-after': { value: String(remainingSeconds || 300) },
    },
    body: {
      encoding: 'text',
      data: JSON.stringify({
        statusCode: 503,
        code: 'MAINTENANCE',
        message: 'The site is under maintenance.',
        details: { endsAt: endsAt, remainingSeconds: remainingSeconds },
      }),
    },
  };
}
