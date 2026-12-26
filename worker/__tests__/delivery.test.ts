import { describe, expect, it, vi } from 'vitest';
import { canDeliver, connectedActions, missingDeliveryKeys } from '../delivery';

const wf = (type: string) => ({
  nodes: [{ id: 's', type: 'polymarket' }, { id: 'a', type }, { id: 'other', type: 'sms' }],
  edges: [{ source: 's', target: 'a' }],
});

describe('canDeliver', () => {
  it('refuses email and Telegram alerts when their key is missing', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(canDeliver(wf('email'), 's', {} as any)).toBe(false);
    expect(canDeliver(wf('telegram'), 's', {} as any)).toBe(false);
    expect(canDeliver(wf('email'), 's', { AGENT_MAIL_API_KEY: 'k' } as any)).toBe(true);
    expect(canDeliver(wf('telegram'), 's', { TELEGRAM_BOT_TOKEN: 'k' } as any)).toBe(true);
  });

  it('needs every Twilio setting for SMS', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const env = { TWILIO_ACCOUNT_SID: 'a', TWILIO_AUTH_TOKEN: 'b' };
    expect(canDeliver(wf('sms'), 's', env as any)).toBe(false);
    expect(canDeliver(wf('sms'), 's', { ...env, TWILIO_PHONE_NUMBER: 'c' } as any)).toBe(true);
  });

  it('ignores actions the source is not connected to, and channels without keys', () => {
    expect(canDeliver(wf('discord'), 's', {} as any)).toBe(true);
    expect(connectedActions(wf('discord'), 's').map(n => n.id)).toEqual(['a']);
  });
});

describe('missingDeliveryKeys', () => {
  it('lists each channel that cannot send', () => {
    expect(missingDeliveryKeys({ TELEGRAM_BOT_TOKEN: 'k' } as any)).toEqual([
      { type: 'email', key: 'AGENT_MAIL_API_KEY' },
      { type: 'sms', key: 'TWILIO_ACCOUNT_SID' },
    ]);
  });

  it('is empty when every channel is set up', () => {
    const env = {
      AGENT_MAIL_API_KEY: 'k', TELEGRAM_BOT_TOKEN: 'k',
      TWILIO_ACCOUNT_SID: 'a', TWILIO_AUTH_TOKEN: 'b', TWILIO_PHONE_NUMBER: 'c',
    };
    expect(missingDeliveryKeys(env as any)).toEqual([]);
  });
});
