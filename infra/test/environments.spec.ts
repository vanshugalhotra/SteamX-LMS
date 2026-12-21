import { describe, expect, it } from 'vitest';
import { ENVIRONMENTS, loadEnvironmentConfig } from '../lib/environments/index.js';
import { stagingConfig } from '../lib/environments/staging.js';
import type { EnvConfig } from '../lib/environments/types.js';

const ALERTS = { STEAMX_ALERT_EMAILS: 'oncall@example.com' };
const only = (config: EnvConfig) => ({ [config.envName]: config });

describe('loadEnvironmentConfig', () => {
  it('rejects environments that are not configured', () => {
    expect(() => loadEnvironmentConfig(ENVIRONMENTS, { env: 'production' }, ALERTS)).toThrow(
      'Unknown environment "production"; defined: staging.',
    );
  });

  it('selects the environment named by -c env and defaults to staging', () => {
    const production: EnvConfig = {
      ...stagingConfig,
      envName: 'production',
      account: '000000000000',
      protectData: true,
      dbFinalSnapshotOnDelete: true,
    };
    const environments = { staging: stagingConfig, production };

    expect(loadEnvironmentConfig(environments, {}, ALERTS).config.envName).toBe('staging');
    expect(loadEnvironmentConfig(environments, { env: 'production' }, ALERTS).config.account).toBe(
      '000000000000',
    );
  });

  it('rejects a config filed under another environment name', () => {
    expect(() =>
      loadEnvironmentConfig({ production: stagingConfig }, { env: 'production' }, ALERTS),
    ).toThrow('Unknown environment "production"');
  });

  it('rejects an appOrigin outside the hosted zone, which would publish no working DNS record', () => {
    expect(() =>
      loadEnvironmentConfig(
        only({ ...stagingConfig, appOrigin: 'https://learn.other.example' }),
        {},
        ALERTS,
      ),
    ).toThrow('is not inside the hosted zone');
  });

  it('uses the supplied environment configuration and region override', () => {
    const config = {
      ...stagingConfig,
      region: 'us-west-2',
      domainName: 'example.com',
      appOrigin: 'https://learn.example.com',
    };
    const loaded = loadEnvironmentConfig(
      only(config),
      { env: 'staging', region: 'eu-west-1' },
      ALERTS,
    );

    expect(loaded.config).toMatchObject({
      ...config,
      region: 'eu-west-1',
    });
    expect(loaded.config).not.toBe(config);
  });

  it('includes the account from config', () => {
    const loaded = loadEnvironmentConfig(ENVIRONMENTS, {}, ALERTS);
    expect(loaded.config.account).toBe(stagingConfig.account);
  });

  it('requires a final database snapshot when data is protected', () => {
    expect(() =>
      loadEnvironmentConfig(
        only({ ...stagingConfig, protectData: true, dbFinalSnapshotOnDelete: false }),
        {},
        ALERTS,
      ),
    ).toThrow('dbFinalSnapshotOnDelete must be true when protectData is true');
  });

  it('rejects a malformed GitHub repository', () => {
    expect(() =>
      loadEnvironmentConfig(only({ ...stagingConfig, githubRepo: 'owner/repo/extra' }), {}, ALERTS),
    ).toThrow('githubRepo must be in owner/repo format');
  });

  it('requires at least one alert email', () => {
    for (const value of [undefined, '', ' , ']) {
      expect(() => loadEnvironmentConfig(ENVIRONMENTS, {}, { STEAMX_ALERT_EMAILS: value })).toThrow(
        'STEAMX_ALERT_EMAILS is required',
      );
    }
  });

  it('reads a comma-separated alert email list, trimmed and without duplicates', () => {
    const loaded = loadEnvironmentConfig(
      ENVIRONMENTS,
      {},
      { STEAMX_ALERT_EMAILS: ' a@example.com, b@example.com ,a@example.com,' },
    );
    expect(loaded.alertEmails).toEqual(['a@example.com', 'b@example.com']);
  });

  it('rejects a malformed alert email so alerts are not sent nowhere', () => {
    expect(() =>
      loadEnvironmentConfig(
        ENVIRONMENTS,
        {},
        { STEAMX_ALERT_EMAILS: 'a@example.com; b@example.com' },
      ),
    ).toThrow('STEAMX_ALERT_EMAILS has an invalid address');
  });
});
