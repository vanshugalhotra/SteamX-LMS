import { describe, expect, it } from 'vitest';
import {
  ENVIRONMENTS,
  loadEnvironmentConfig,
  parseEnvironmentFlag,
} from '../lib/environments/index.js';
import { productionConfig } from '../lib/environments/production.js';
import { stagingConfig } from '../lib/environments/staging.js';
import type { EnvConfig } from '../lib/environments/types.js';

const ALERTS = { STEAMX_ALERT_EMAILS: 'oncall@example.com' };
const only = (config: EnvConfig) => ({ [config.envName]: config });
// Production's account and signing key are placeholders until its AWS account exists.
const ACCOUNT_AND_KEY_FROM_STAGING = {
  account: stagingConfig.account,
  mediaSigningPublicKeyPem: stagingConfig.mediaSigningPublicKeyPem,
};

describe('loadEnvironmentConfig', () => {
  it('rejects environments that are not configured', () => {
    expect(() => loadEnvironmentConfig(ENVIRONMENTS, { env: 'prod' }, ALERTS)).toThrow(
      'Unknown environment "prod"; defined: staging, production.',
    );
  });

  it('requires -c env, so nothing is synthesized for a default environment', () => {
    expect(() => loadEnvironmentConfig(ENVIRONMENTS, {}, ALERTS)).toThrow(
      'Name the environment: pnpm infra:synth --<env>, or cdk ... -c env=<name>; defined: staging, production.',
    );
  });

  it('selects the environment named by -c env', () => {
    const production: EnvConfig = {
      ...stagingConfig,
      envName: 'production',
      account: '000000000000',
      protectData: true,
      dbFinalSnapshotOnDelete: true,
    };
    const environments = { staging: stagingConfig, production };

    expect(loadEnvironmentConfig(environments, { env: 'staging' }, ALERTS).config.envName).toBe(
      'staging',
    );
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
        { env: 'staging' },
        ALERTS,
      ),
    ).toThrow('is not inside the hosted zone');
  });

  it('takes the region from the environment config only, never from AWS_REGION', () => {
    const config = { ...stagingConfig, region: 'us-west-2' };
    const loaded = loadEnvironmentConfig(
      only(config),
      { env: 'staging' },
      { ...ALERTS, AWS_REGION: 'eu-west-1' },
    );

    expect(loaded.config.region).toBe('us-west-2');
  });

  it('includes the account from config', () => {
    const loaded = loadEnvironmentConfig(ENVIRONMENTS, { env: 'staging' }, ALERTS);
    expect(loaded.config.account).toBe(stagingConfig.account);
  });

  it('requires a final database snapshot when data is protected', () => {
    expect(() =>
      loadEnvironmentConfig(
        only({ ...stagingConfig, protectData: true, dbFinalSnapshotOnDelete: false }),
        { env: 'staging' },
        ALERTS,
      ),
    ).toThrow('dbFinalSnapshotOnDelete must be true when protectData is true');
  });

  it('rejects an account that is not a 12-digit id, so an unfilled placeholder fails synth', () => {
    for (const account of ['', '12345', '76177487611a']) {
      expect(() =>
        loadEnvironmentConfig(only({ ...stagingConfig, account }), { env: 'staging' }, ALERTS),
      ).toThrow('account for staging must be a 12-digit AWS account id');
    }
  });

  it('rejects a media signing key that is not a PEM public key', () => {
    expect(() =>
      loadEnvironmentConfig(
        only({ ...stagingConfig, mediaSigningPublicKeyPem: '' }),
        { env: 'staging' },
        ALERTS,
      ),
    ).toThrow('mediaSigningPublicKeyPem for staging must be a PEM public key');
  });

  it('rejects a malformed GitHub repository', () => {
    expect(() =>
      loadEnvironmentConfig(
        only({ ...stagingConfig, githubRepo: 'owner/repo/extra' }),
        { env: 'staging' },
        ALERTS,
      ),
    ).toThrow('githubRepo must be in owner/repo format');
  });

  it('requires at least one alert email', () => {
    for (const value of [undefined, '', ' , ']) {
      expect(() =>
        loadEnvironmentConfig(ENVIRONMENTS, { env: 'staging' }, { STEAMX_ALERT_EMAILS: value }),
      ).toThrow('STEAMX_ALERT_EMAILS is required');
    }
  });

  it('reads a comma-separated alert email list, trimmed and without duplicates', () => {
    const loaded = loadEnvironmentConfig(
      ENVIRONMENTS,
      { env: 'staging' },
      { STEAMX_ALERT_EMAILS: ' a@example.com, b@example.com ,a@example.com,' },
    );
    expect(loaded.alertEmails).toEqual(['a@example.com', 'b@example.com']);
  });

  it('rejects a malformed alert email so alerts are not sent nowhere', () => {
    expect(() =>
      loadEnvironmentConfig(
        ENVIRONMENTS,
        { env: 'staging' },
        { STEAMX_ALERT_EMAILS: 'a@example.com; b@example.com' },
      ),
    ).toThrow('STEAMX_ALERT_EMAILS has an invalid address');
  });
});

describe('productionConfig', () => {
  it('protects data and keeps two weeks of backups', () => {
    expect(productionConfig).toMatchObject({
      envName: 'production',
      protectData: true,
      dbFinalSnapshotOnDelete: true,
      dbBackupRetentionDays: 14,
    });
  });

  it('serves the app from its own zone', () => {
    const filled = { ...productionConfig, ...ACCOUNT_AND_KEY_FROM_STAGING };
    const loaded = loadEnvironmentConfig(only(filled), { env: 'production' }, ALERTS);
    expect(loaded.config.appOrigin).toBe('https://learn.thesteamx.com');
  });
});

describe('parseEnvironmentFlag', () => {
  const production: EnvConfig = {
    ...stagingConfig,
    envName: 'production',
    protectData: true,
    dbFinalSnapshotOnDelete: true,
  };
  const environments = { staging: stagingConfig, production };

  it('selects the flagged environment and passes the other args through in order', () => {
    const parsed = parseEnvironmentFlag(environments, ['app', '--staging', '--local-dev'], true);
    expect(parsed.config.envName).toBe('staging');
    expect(parsed.args).toEqual(['app', '--local-dev']);
  });

  it('requires exactly one known environment flag, so nothing runs against a default', () => {
    for (const argv of [[], ['app'], ['--prod'], ['--staging', '--production']]) {
      expect(() => parseEnvironmentFlag(environments, argv, true)).toThrow(
        'Pass exactly one environment flag: --staging, --production.',
      );
    }
  });

  it('refuses a protected environment for data-destroying commands and lists only the allowed ones', () => {
    expect(() => parseEnvironmentFlag(environments, ['--production'], false)).toThrow(
      'Not allowed on production: its data is protected. Allowed: --staging.',
    );
    expect(parseEnvironmentFlag(environments, ['--production'], true).config.envName).toBe(
      'production',
    );
  });
});
