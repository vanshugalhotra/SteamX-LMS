export const LOCAL_DEV_CORS_ORIGINS = ['http://localhost:3000', 'http://localhost:5173'];

export function parseLocalDevContext(value: unknown): boolean {
  if (value === undefined || value === false || value === 'false') {
    return false;
  }
  if (value === true || value === 'true') {
    return true;
  }
  throw new Error('CDK context "localDev" must be true or false.');
}
