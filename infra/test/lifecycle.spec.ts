import { describe, expect, it } from 'vitest';
import { decideRdsStatusAction } from '../scripts/helpers.js';

describe('decideRdsStatusAction', () => {
  it('does nothing when RDS is available', () => {
    expect(decideRdsStatusAction('available')).toEqual({ type: 'none' });
  });

  it('starts and waits when RDS is stopped', () => {
    expect(decideRdsStatusAction('stopped')).toEqual({ type: 'start-and-wait' });
  });

  it('waits for stopped RDS before starting after a destroy race', () => {
    expect(decideRdsStatusAction('stopping')).toEqual({ type: 'wait-for-stopped' });
  });

  it('waits for available for starting and other transitional states', () => {
    expect(decideRdsStatusAction('starting')).toEqual({ type: 'wait-for-available' });
    expect(decideRdsStatusAction('rebooting')).toEqual({ type: 'wait-for-available' });
  });

  it('throws for unknown or failed statuses', () => {
    expect(() => decideRdsStatusAction('failed')).toThrow('Unknown or failed RDS status: failed');
  });
});
