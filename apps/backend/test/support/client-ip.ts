export function setClientIp<RequestType extends { set(name: string, value: string): RequestType }>(
  testRequest: RequestType,
  ip: string,
): RequestType {
  return testRequest.set('X-Forwarded-For', `${ip}, 203.0.113.10`);
}
