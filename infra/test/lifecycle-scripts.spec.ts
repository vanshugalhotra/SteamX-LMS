import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const scriptsDir = new URL('../scripts/', import.meta.url);

describe('lifecycle scripts', () => {
  // The CDK app refuses to run without -c env; a direct `cdk` call would fail after the operator confirmed.
  it('call CDK only through runCdk, which always passes -c env', () => {
    const direct = readdirSync(scriptsDir)
      .filter((file) => file.endsWith('.ts'))
      .flatMap((file) =>
        readFileSync(new URL(file, scriptsDir), 'utf8')
          .split('\n')
          .filter((line) => line.includes('exec cdk') && !line.includes('-c env=${config.envName}'))
          .map((line) => `${file}: ${line.trim()}`),
      );
    expect(direct).toEqual([]);
  });
});
