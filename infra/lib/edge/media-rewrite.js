function handler(event) {
  var request = event.request;
  var uri = request.uri;
  var path =
    /^\/media\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/hls\/[A-Za-z0-9._~-]+(?:\/[A-Za-z0-9._~-]+)*$/;

  var segments = uri.split('/');
  var hasDotSegment = segments.some(function (segment) {
    return segment === '.' || segment === '..';
  });

  if (uri.indexOf('%') !== -1 || uri.indexOf('//') !== -1 || hasDotSegment || !path.test(uri)) {
    return {
      statusCode: 403,
      statusDescription: 'Forbidden',
      headers: {
        'cache-control': { value: 'no-store' },
        'x-media-path-rejected': { value: 'true' },
      },
    };
  }

  request.uri = uri.substring(6);
  return request;
}
