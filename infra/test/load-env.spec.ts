import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadEnvFile } from '../lib/load-env.js';

describe('loadEnvFile', () => {
  it('loads env values without overriding values already set by the shell', () => {
    const directory = mkdtempSync(join(tmpdir(), 'steamx-infra-env-'));
    const envFile = join(directory, '.env');
    const suffix = randomUUID().replace(/-/g, '');
    const loadedKey = `STEAMX_INFRA_ENV_LOADED_${suffix}`;
    const existingKey = `STEAMX_INFRA_ENV_EXISTING_${suffix}`;
    const previousExistingValue = process.env[existingKey];

    try {
      process.env[existingKey] = 'shell-value';
      writeFileSync(envFile, `${loadedKey}=file-value\n${existingKey}=file-value\n`);
      loadEnvFile(pathToFileURL(envFile));

      expect(process.env[loadedKey]).toBe('file-value');
      expect(process.env[existingKey]).toBe('shell-value');
    } finally {
      delete process.env[loadedKey];
      if (previousExistingValue === undefined) {
        delete process.env[existingKey];
      } else {
        process.env[existingKey] = previousExistingValue;
      }
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('does nothing when the env file is absent', () => {
    const missingFile = pathToFileURL(join(tmpdir(), `steamx-missing-env-${Date.now()}`));
    expect(() => loadEnvFile(missingFile)).not.toThrow();
  });
});
