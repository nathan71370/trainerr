/**
 * Web Push on this device: can it, is it on, switching it on and off. The subscription belongs to the
 * member signed in: sending it again moves the device to them (the server keeps one row per endpoint).
 */
import { api } from './api';

export type PushSupport = 'ok' | 'needs-install' | 'unsupported';

/** What the page sees of the browser; read at each call so tests can stub the globals. */
const env = () =>
  globalThis as unknown as {
    navigator?: { userAgent?: string; maxTouchPoints?: number; standalone?: boolean; serviceWorker?: ServiceWorkerContainer };
    matchMedia?: (q: string) => { matches: boolean };
    PushManager?: unknown;
    Notification?: { permission: NotificationPermission; requestPermission(): Promise<NotificationPermission> };
  };

/** iPhone, iPod, or an iPad (which may ask for desktop sites: a Mac user agent with a touch screen). */
function isIOS(nav: { userAgent?: string; maxTouchPoints?: number }): boolean {
  const ua = nav.userAgent ?? '';
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (nav.maxTouchPoints ?? 0) > 1);
}

/** On iOS, push only works in an app added to the home screen. */
export function pushSupport(): PushSupport {
  const g = env();
  const nav = g.navigator;
  if (!nav) return 'unsupported';
  const standalone = nav.standalone === true || (typeof g.matchMedia === 'function' && g.matchMedia('(display-mode: standalone)').matches);
  if (isIOS(nav) && (!g.PushManager || !standalone)) return 'needs-install';
  if (!nav.serviceWorker || !g.PushManager || !g.Notification) return 'unsupported';
  return 'ok';
}

/** A base64url string (the VAPID public key) as bytes. */
export function keyToBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const b64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** `?session=<id>` of a notification link, or null. */
export function sessionFromLocation(search: string): number | null {
  const v = new URLSearchParams(search).get('session');
  if (v === null || !/^[1-9]\d{0,14}$/.test(v)) return null;
  return Number(v);
}

/** `?review=1` of the notification of an automatic weekly review. */
export const reviewFromLocation = (search: string): boolean => new URLSearchParams(search).get('review') === '1';

/** The service worker, or null when it is not there within a few seconds (dev server, blocked worker). */
async function registration(): Promise<ServiceWorkerRegistration | null> {
  const sw = env().navigator?.serviceWorker;
  if (!sw) return null;
  return Promise.race([sw.ready, new Promise<null>((r) => setTimeout(() => r(null), 8000))]);
}

function sameKey(a: ArrayBuffer | null | undefined, b: Uint8Array): boolean {
  if (!a) return false;
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
}

function send(sub: PushSubscription): Promise<unknown> {
  const j = sub.toJSON();
  return api.pushSubscribe({ endpoint: sub.endpoint, keys: { p256dh: j.keys?.p256dh ?? '', auth: j.keys?.auth ?? '' } });
}

/** The device's subscription for `publicKey`: kept when made with that key, otherwise (the server's keys changed) made again. */
async function subscription(reg: ServiceWorkerRegistration, publicKey: string): Promise<PushSubscription> {
  const key = keyToBytes(publicKey);
  const existing = await reg.pushManager.getSubscription();
  if (existing && sameKey(existing.options.applicationServerKey, key)) return existing;
  if (existing) await existing.unsubscribe();
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
}

/** Asks permission when needed, subscribes and sends the subscription to the server (always: it heals a dropped row). */
export async function enablePush(publicKey: string): Promise<'on' | 'denied' | 'failed'> {
  const N = env().Notification;
  if (pushSupport() !== 'ok' || !N) return 'failed';
  let permission = N.permission;
  if (permission === 'default') permission = await N.requestPermission();
  if (permission === 'denied') return 'denied';
  if (permission !== 'granted') return 'failed';
  try {
    const reg = await registration();
    if (!reg) return 'failed';
    await send(await subscription(reg, publicKey));
    return 'on';
  } catch {
    return 'failed';
  }
}

/** Removes the device on the server first (so nothing is sent to it any more), then in the browser. */
export async function disablePush(): Promise<void> {
  if (pushSupport() !== 'ok') return;
  const reg = await registration();
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  if (!sub) return;
  await api.pushUnsubscribe(sub.endpoint);
  await sub.unsubscribe();
}

/**
 * Sign-out: the device is removed on the server so the member leaving gets nothing more here; the browser
 * subscription is kept, so the next member who signs in on this device takes it over (resyncPush). Gives up after
 * `timeoutMs` (the sign-out must not wait); never rejects.
 */
export function detachPush(timeoutMs = 2000): Promise<void> {
  const work = (async () => {
    if (pushSupport() !== 'ok') return;
    const reg = await registration();
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    if (sub) await api.pushUnsubscribe(sub.endpoint);
  })().catch(() => undefined);
  return Promise.race([work, new Promise<void>((r) => setTimeout(r, timeoutMs))]);
}

export async function isPushOn(): Promise<boolean> {
  if (pushSupport() !== 'ok' || env().Notification?.permission !== 'granted') return false;
  try {
    const reg = await registration();
    return !!reg && (await reg.pushManager.getSubscription()) !== null;
  } catch {
    return false;
  }
}

/** At start: a device already allowed and subscribed is sent again, silently, for the member signed in now. */
export async function resyncPush(publicKey: string): Promise<void> {
  try {
    if (pushSupport() !== 'ok' || env().Notification?.permission !== 'granted') return;
    const reg = await registration();
    if (!reg || !(await reg.pushManager.getSubscription())) return;
    await send(await subscription(reg, publicKey));
  } catch {
    /* nothing to show: the switch in the settings tells the truth */
  }
}
