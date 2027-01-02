// Viewer request for pages: shows the maintenance page while the flag is set, else serves the SPA.
// Repeats readMaintenance and isBypass from api-maintenance.js; CloudFront Functions cannot import files.
import cf from 'cloudfront';

const MAINTENANCE_PAGE = __MAINTENANCE_PAGE__;
const BYPASS = 'maintenance-bypass';

// Any failure counts as "off": a broken flag must not take the site down.
async function readMaintenance() {
  try {
    // CloudFront rejects the whole function when `await` is inside a call's arguments.
    const flag = await cf.kvs().get('maintenance');
    return JSON.parse(flag);
  } catch (error) {
    return null;
  }
}

// `item` is the bypass cookie or link parameter, if the visitor sent one.
function isBypass(item, maintenance) {
  return Boolean(item && item.value && item.value === maintenance.bypassToken);
}

function maintenancePage(maintenance) {
  const endsAt = typeof maintenance.endsAt === 'number' ? maintenance.endsAt : null;
  const remainingSeconds =
    endsAt === null ? null : Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
  const state = JSON.stringify({ endsAt: endsAt, remainingSeconds: remainingSeconds });
  return {
    statusCode: 503,
    headers: {
      'content-type': { value: 'text/html; charset=utf-8' },
      'cache-control': { value: 'no-store' },
      'retry-after': { value: String(remainingSeconds || 300) },
    },
    body: { encoding: 'text', data: MAINTENANCE_PAGE.replace('__MAINTENANCE_STATE__', state) },
  };
}

async function handler(event) {
  const request = event.request;
  if (/^\/media(?:\/|%2f)/i.test(request.uri) && request.uri.indexOf('/media/') !== 0) {
    return {
      statusCode: 403,
      statusDescription: 'Forbidden',
      headers: {
        'cache-control': { value: 'no-store' },
        'x-media-path-rejected': { value: 'true' },
      },
    };
  }
  // Files (JS, CSS, fonts) skip the flag: open tabs may still need them.
  if (/\.[^/]+$/.test(request.uri)) {
    return request;
  }

  const maintenance = await readMaintenance();
  if (maintenance) {
    if (isBypass(request.querystring[BYPASS], maintenance)) {
      const cookies = {};
      cookies[BYPASS] = {
        value: maintenance.bypassToken,
        attributes: 'Path=/; Secure; HttpOnly; SameSite=Lax',
      };
      // The redirect takes the token out of the address bar.
      return {
        statusCode: 302,
        headers: { location: { value: '/' }, 'cache-control': { value: 'no-store' } },
        cookies: cookies,
      };
    }
    if (!isBypass(request.cookies[BYPASS], maintenance)) {
      return maintenancePage(maintenance);
    }
  }

  request.uri = '/index.html';
  return request;
}
