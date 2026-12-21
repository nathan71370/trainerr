import { afterEach, describe, expect, test, vi } from 'vitest';
import { detachPush, disablePush, enablePush, isPushOn, keyToBytes, pushSupport, resyncPush, reviewFromLocation, sessionFromLocation } from './push';

afterEach(() => {
  vi.unstubAllGlobals();
});

const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
/** iPadOS asks for desktop sites: a Mac user agent, but a touch screen */
const IPAD_DESKTOP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15';

/** A browser as `pushSupport` sees it. */
function browser({ ua = ANDROID, touch = 5, standalone = false, pushManager = true, notification = true, serviceWorker = true } = {}) {
  vi.stubGlobal('navigator', { userAgent: ua, maxTouchPoints: touch, ...(serviceWorker ? { serviceWorker: {} } : {}) });
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: standalone && q === '(display-mode: standalone)' }));
  vi.stubGlobal('PushManager', pushManager ? function PushManager() {} : undefined);
  vi.stubGlobal('Notification', notification ? { permission: 'default' } : undefined);
}

describe('keyToBytes', () => {
  test('decodes base64url without padding', () => {
    expect([...keyToBytes('AQID')]).toEqual([1, 2, 3]);
    expect([...keyToBytes('-_8')]).toEqual([251, 255]);
    expect([...keyToBytes('AQ')]).toEqual([1]);
  });
  test('a 65-byte VAPID public key', () => {
    const key = 'B' + 'A'.repeat(86);
    const bytes = keyToBytes(key);
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.length).toBe(65);
    expect(bytes[0]).toBe(4);
  });
});

describe('sessionFromLocation', () => {
  test('reads the session id', () => {
    expect(sessionFromLocation('?session=12')).toBe(12);
    expect(sessionFromLocation('?a=1&session=7')).toBe(7);
  });
  test('junk is no session', () => {
    for (const s of ['?session=abc', '?session=-1', '?session=0', '?session=1.5', '?session=12abc', '?session=', '?session=99999999999999999999'])
      expect(sessionFromLocation(s), s).toBeNull();
  });
  test('no query, no session', () => {
    expect(sessionFromLocation('')).toBeNull();
    expect(sessionFromLocation('?other=3')).toBeNull();
  });
});

describe('reviewFromLocation', () => {
  test('the link of the weekly review notification, and nothing else', () => {
    expect(reviewFromLocation('?review=1')).toBe(true);
    expect(reviewFromLocation('?a=2&review=1')).toBe(true);
    for (const s of ['', '?review=', '?review=0', '?review=yes', '?session=1']) expect(reviewFromLocation(s), s).toBe(false);
  });
});

describe('pushSupport', () => {
  test('a browser with a service worker, PushManager and Notification', () => {
    browser();
    expect(pushSupport()).toBe('ok');
  });
  test('without PushManager, outside iOS: unsupported', () => {
    browser({ pushManager: false });
    expect(pushSupport()).toBe('unsupported');
    browser({ serviceWorker: false });
    expect(pushSupport()).toBe('unsupported');
    browser({ notification: false });
    expect(pushSupport()).toBe('unsupported');
  });
  test('iPhone in Safari: needs to be added to the home screen first', () => {
    browser({ ua: IPHONE, pushManager: false, notification: false });
    expect(pushSupport()).toBe('needs-install');
    browser({ ua: IPHONE });
    expect(pushSupport()).toBe('needs-install');
  });
  test('iPhone, added to the home screen', () => {
    browser({ ua: IPHONE, standalone: true });
    expect(pushSupport()).toBe('ok');
  });
  test('iPad asking for desktop sites is still iOS; a real Mac is not', () => {
    browser({ ua: IPAD_DESKTOP, touch: 5 });
    expect(pushSupport()).toBe('needs-install');
    browser({ ua: IPAD_DESKTOP, touch: 0 });
    expect(pushSupport()).toBe('ok');
  });
  test('no navigator at all (server, worker): unsupported', () => {
    vi.stubGlobal('navigator', undefined);
    expect(pushSupport()).toBe('unsupported');
  });
});

// ---- subscribe path, with a stubbed push manager ----

const KEY = 'AQID';
const OTHER_KEY = 'BAUG';

interface FakeSub {
  endpoint: string;
  options: { applicationServerKey: ArrayBuffer | null };
  unsubscribe: ReturnType<typeof vi.fn>;
  toJSON(): unknown;
}
function fakeSub(endpoint: string, key: string | null): FakeSub {
  return {
    endpoint,
    options: { applicationServerKey: key ? (keyToBytes(key).buffer as ArrayBuffer) : null },
    unsubscribe: vi.fn(async () => true),
    toJSON: () => ({ endpoint, expirationTime: null, keys: { p256dh: 'p', auth: 'a' } }),
  };
}

/** A supported browser whose push manager holds `existing`; `calls` records the order of what happened. */
function device({ permission = 'default' as NotificationPermission, answer = 'granted' as NotificationPermission, existing = null as FakeSub | null, status = 204 } = {}) {
  const calls: string[] = [];
  let current = existing;
  const pushManager = {
    getSubscription: vi.fn(async () => current),
    subscribe: vi.fn(async (o: { userVisibleOnly: boolean; applicationServerKey: Uint8Array }) => {
      calls.push(`subscribe ${[...o.applicationServerKey].join(',')} ${o.userVisibleOnly}`);
      current = fakeSub('https://fcm.googleapis.com/fcm/send/new', null);
      return current;
    }),
  };
  if (existing) existing.unsubscribe.mockImplementation(async () => (calls.push('unsubscribe'), (current = null), true));
  const notification = {
    permission,
    requestPermission: vi.fn(async () => {
      calls.push('ask');
      notification.permission = answer;
      return answer;
    }),
  };
  vi.stubGlobal('navigator', { userAgent: ANDROID, maxTouchPoints: 5, serviceWorker: { ready: Promise.resolve({ pushManager }) } });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('PushManager', function PushManager() {});
  vi.stubGlobal('Notification', notification);
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    calls.push(`${init.method} ${url} ${init.body ?? ''}`);
    return new Response(status === 204 ? null : JSON.stringify({ error: 'x' }), { status });
  });
  vi.stubGlobal('fetch', fetch);
  return { calls, pushManager, notification };
}

describe('enablePush', () => {
  test('asks, subscribes with the server key, then sends the subscription', async () => {
    const { calls } = device();
    expect(await enablePush(KEY)).toBe('on');
    expect(calls).toEqual([
      'ask',
      'subscribe 1,2,3 true',
      'POST /api/push/subscriptions {"endpoint":"https://fcm.googleapis.com/fcm/send/new","keys":{"p256dh":"p","auth":"a"}}',
    ]);
  });
  test('refused: denied, nothing subscribed', async () => {
    const { calls } = device({ answer: 'denied' });
    expect(await enablePush(KEY)).toBe('denied');
    expect(calls).toEqual(['ask']);
  });
  test('already blocked: denied without asking', async () => {
    const { calls } = device({ permission: 'denied' });
    expect(await enablePush(KEY)).toBe('denied');
    expect(calls).toEqual([]);
  });
  test('prompt dismissed: failed', async () => {
    const { calls } = device({ answer: 'default' });
    expect(await enablePush(KEY)).toBe('failed');
    expect(calls).toEqual(['ask']);
  });
  test('an existing subscription with the same key is sent again (heals a device dropped server-side)', async () => {
    const { calls } = device({ permission: 'granted', existing: fakeSub('https://fcm.googleapis.com/fcm/send/old', KEY) });
    expect(await enablePush(KEY)).toBe('on');
    expect(calls).toEqual(['POST /api/push/subscriptions {"endpoint":"https://fcm.googleapis.com/fcm/send/old","keys":{"p256dh":"p","auth":"a"}}']);
  });
  test('an existing subscription made with another key is replaced', async () => {
    const { calls } = device({ permission: 'granted', existing: fakeSub('https://fcm.googleapis.com/fcm/send/old', OTHER_KEY) });
    expect(await enablePush(KEY)).toBe('on');
    expect(calls).toEqual([
      'unsubscribe',
      'subscribe 1,2,3 true',
      'POST /api/push/subscriptions {"endpoint":"https://fcm.googleapis.com/fcm/send/new","keys":{"p256dh":"p","auth":"a"}}',
    ]);
  });
  test('the server refuses the subscription: failed', async () => {
    device({ permission: 'granted', status: 400 });
    expect(await enablePush(KEY)).toBe('failed');
  });
  test('the push service fails: failed', async () => {
    const { pushManager } = device({ permission: 'granted' });
    pushManager.subscribe.mockRejectedValueOnce(new Error('push service not available'));
    expect(await enablePush(KEY)).toBe('failed');
  });
});

describe('disablePush', () => {
  test('deletes on the server first, then unsubscribes', async () => {
    const { calls } = device({ permission: 'granted', existing: fakeSub('https://fcm.googleapis.com/fcm/send/old', KEY) });
    await disablePush();
    expect(calls).toEqual(['DELETE /api/push/subscriptions {"endpoint":"https://fcm.googleapis.com/fcm/send/old"}', 'unsubscribe']);
  });
  test('the server fails: the device stays subscribed', async () => {
    const sub = fakeSub('https://fcm.googleapis.com/fcm/send/old', KEY);
    device({ permission: 'granted', existing: sub, status: 500 });
    await expect(disablePush()).rejects.toThrow();
    expect(sub.unsubscribe).not.toHaveBeenCalled();
  });
  test('nothing subscribed: nothing to do', async () => {
    const { calls } = device({ permission: 'granted' });
    await disablePush();
    expect(calls).toEqual([]);
  });
});

describe('detachPush (sign-out)', () => {
  test('deletes this device on the server and keeps the browser subscription', async () => {
    const sub = fakeSub('https://fcm.googleapis.com/fcm/send/old', KEY);
    const { calls } = device({ permission: 'granted', existing: sub });
    await detachPush();
    expect(calls).toEqual(['DELETE /api/push/subscriptions {"endpoint":"https://fcm.googleapis.com/fcm/send/old"}']);
    expect(sub.unsubscribe).not.toHaveBeenCalled();
  });
  test('nothing subscribed or unsupported browser: nothing sent', async () => {
    const { calls } = device({ permission: 'granted' });
    await detachPush();
    expect(calls).toEqual([]);
    browser({ pushManager: false });
    await expect(detachPush()).resolves.toBeUndefined();
  });
  test('the server fails: resolves anyway', async () => {
    device({ permission: 'granted', existing: fakeSub('https://fcm.googleapis.com/fcm/send/old', KEY), status: 500 });
    await expect(detachPush()).resolves.toBeUndefined();
  });
  test('a server that does not answer: resolves after the timeout', async () => {
    device({ permission: 'granted', existing: fakeSub('https://fcm.googleapis.com/fcm/send/old', KEY) });
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
    const t = Date.now();
    await expect(detachPush(50)).resolves.toBeUndefined();
    expect(Date.now() - t).toBeLessThan(1000);
  });
});

describe('isPushOn', () => {
  test('on with permission and a subscription', async () => {
    device({ permission: 'granted', existing: fakeSub('https://fcm.googleapis.com/fcm/send/old', KEY) });
    expect(await isPushOn()).toBe(true);
  });
  test('off without a subscription or without permission', async () => {
    device({ permission: 'granted' });
    expect(await isPushOn()).toBe(false);
    device({ permission: 'denied', existing: fakeSub('https://fcm.googleapis.com/fcm/send/old', KEY) });
    expect(await isPushOn()).toBe(false);
  });
  test('unsupported browser: off', async () => {
    browser({ pushManager: false });
    expect(await isPushOn()).toBe(false);
  });
});

describe('resyncPush', () => {
  test('granted and subscribed: the subscription is sent again, without asking', async () => {
    const { calls } = device({ permission: 'granted', existing: fakeSub('https://fcm.googleapis.com/fcm/send/old', KEY) });
    await resyncPush(KEY);
    expect(calls).toEqual(['POST /api/push/subscriptions {"endpoint":"https://fcm.googleapis.com/fcm/send/old","keys":{"p256dh":"p","auth":"a"}}']);
  });
  test('not granted or not subscribed: nothing', async () => {
    let d = device({ permission: 'default', existing: fakeSub('https://fcm.googleapis.com/fcm/send/old', KEY) });
    await resyncPush(KEY);
    expect(d.calls).toEqual([]);
    d = device({ permission: 'granted' });
    await resyncPush(KEY);
    expect(d.calls).toEqual([]);
  });
  test('never throws', async () => {
    device({ permission: 'granted', existing: fakeSub('https://fcm.googleapis.com/fcm/send/old', KEY), status: 500 });
    await expect(resyncPush(KEY)).resolves.toBeUndefined();
  });
});
