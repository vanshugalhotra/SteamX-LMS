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

  // A hung MediaConvert call would block the poller (no overlapping runs) and the complete request.
  it('sets connection and request timeouts', async () => {
    const client = createMediaConvertClient({ region: 'ap-south-1' });
    const handler = client.config.requestHandler as unknown as {
      configProvider: Promise<{ connectionTimeout?: number; requestTimeout?: number }>;
    };

    await expect(handler.configProvider).resolves.toMatchObject({
      connectionTimeout: 5_000,
      requestTimeout: 15_000,
    });

    client.destroy();
  });
});
