import { describe, expect, it } from 'vitest';
import { originHostname, recordNameInZone } from '../lib/naming.js';

describe('recordNameInZone', () => {
  it('returns the label left of the zone, so any appOrigin subdomain gets its own record', () => {
    expect(recordNameInZone('learn.version26.in', 'version26.in')).toBe('learn');
    expect(recordNameInZone('lms.school.example.com', 'example.com')).toBe('lms.school');
  });

  it('returns undefined for the zone apex', () => {
    expect(recordNameInZone('example.com', 'example.com')).toBeUndefined();
  });

  it('rejects a host outside the zone, including a look-alike suffix', () => {
    expect(() => recordNameInZone('learn.other.com', 'example.com')).toThrow(
      'is not inside the hosted zone',
    );
    expect(() => recordNameInZone('learnexample.com', 'example.com')).toThrow(
      'is not inside the hosted zone',
    );
  });
});

describe('originHostname', () => {
  it('puts the ALB origin under the environment zone', () => {
    expect(originHostname('version26.in')).toBe('origin.version26.in');
  });
});
