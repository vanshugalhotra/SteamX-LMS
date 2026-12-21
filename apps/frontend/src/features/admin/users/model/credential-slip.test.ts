import { describe, expect, it } from 'vitest';
import { getSlipFileName, getSlipText } from './credential-slip';

describe('credential slip', () => {
  it('builds copy text with the ID, password and first-login note', () => {
    const text = getSlipText({ name: 'Alex', steamxId: 'GPS-ALEX123', password: 'k7Pm-x4qR9tz' });

    expect(text).toContain('SteamX ID: GPS-ALEX123');
    expect(text).toContain('Password: k7Pm-x4qR9tz');
    expect(text).toContain('set a new password when you first sign in');
  });

  it('uses a safe file name', () => {
    expect(getSlipFileName('GPS-ALEX123')).toBe('steamx-login-GPS-ALEX123.png');
    expect(getSlipFileName('ADM.1/../x')).toBe('steamx-login-ADM_1____x.png');
  });
});
