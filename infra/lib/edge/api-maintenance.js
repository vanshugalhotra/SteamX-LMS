// Viewer request for /api/*: answers 503 MAINTENANCE while the flag is set, in the API's own error format.
// Repeats readMaintenance and isBypass from spa-rewrite.js; CloudFront Functions cannot import files.
import cf from 'cloudfront';

const BYPASS = 'maintenance-bypass';

// Any failure counts as "off": a broken flag must not take the API down.
async function readMaintenance() {
  try {
    // CloudFront rejects the whole function when `await` is inside a call's arguments.
    const flag = await cf.kvs().get('maintenance');
    return JSON.parse(flag);
  } catch (error) {
    return null;
  }
}

function isBypass(item, maintenance) {
  return Boolean(item && item.value && item.value === maintenance.bypassToken);
}

async function handler(event) {
  const request = event.request;
  const maintenance = await readMaintenance();
  if (!maintenance || isBypass(request.cookies[BYPASS], maintenance)) {
    return request;
  }

  return {
    statusCode: 503,
    statusDescription: 'Service Unavailable',
    headers: {
      'content-type': { value: 'application/json; charset=utf-8' },
      'cache-control': { value: 'no-store' },
    },
    body: {
      encoding: 'text',
      data: JSON.stringify({
        statusCode: 503,
        code: 'MAINTENANCE',
        message: 'The site is under maintenance.',
      }),
    },
  };
}
