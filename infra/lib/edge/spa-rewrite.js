function handler(event) {
  var request = event.request;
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
  if (!/\.[^/]+$/.test(request.uri)) {
    request.uri = '/index.html';
  }
  return request;
}
