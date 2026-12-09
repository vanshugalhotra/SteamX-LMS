import { describe, expect, it } from 'vitest';
import { createMediaConvertClient } from './asset-processing.module.js';

describe('createMediaConvertClient', () => {
  it('uses configured local credentials when provided', async () => {
    const client = createMediaConvertClient({
      region: 'ap-south-1',
      accessKeyId: 'local-dev-access-key',
      secretAccessKey: 'local-dev-secret-key',
    });

    await expect(client.config.credentials()).resolves.toMatchObject({
      accessKeyId: 'local-dev-access-key',
      secretAccessKey: 'local-dev-secret-key',
    });

    client.destroy();
  });
});
