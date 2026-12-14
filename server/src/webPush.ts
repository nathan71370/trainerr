/** The real push sender, the only module that imports `web-push`. */
import type { DatabaseSync } from 'node:sqlite';
import { generateVAPIDKeys, sendNotification, WebPushError } from 'web-push';
import { getSetting, setSetting } from './db.ts';
import type { PushSender } from './push.ts';

const TIMEOUT_MS = 10_000;
const TTL_SECONDS = 24 * 3600;

/** The VAPID pair, generated on first use and kept in the global settings table; the private key never leaves the server. */
function vapidKeys(db: DatabaseSync): { publicKey: string; privateKey: string } {
  const read = () => ({ publicKey: getSetting(db, 'vapid:public'), privateKey: getSetting(db, 'vapid:private') });
  const cur = read();
  if (cur.publicKey && cur.privateKey) return { publicKey: cur.publicKey, privateKey: cur.privateKey };
  const k = generateVAPIDKeys();
  db.exec('BEGIN');
  try {
    setSetting(db, 'vapid:public', k.publicKey);
    setSetting(db, 'vapid:private', k.privateKey);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  return k;
}

/** `subject`: an https: URL or a mailto: address the push services may contact; checked here: a wrong one throws, and the server starts without notifications. */
export function webPushSender(db: DatabaseSync, subject: string, extraHosts: readonly string[] = []): PushSender {
  let protocol = '';
  try { protocol = new URL(subject).protocol; } catch { /* checked below */ }
  if (protocol !== 'https:' && protocol !== 'mailto:') throw new Error('VAPID_SUBJECT must be an https: URL or a mailto: address');
  const { publicKey, privateKey } = vapidKeys(db);
  return {
    publicKey,
    extraHosts,
    async send(to, msg) {
      let timer: NodeJS.Timeout | undefined;
      // web-push's timeout is an idle timeout: the deadline also bounds a service that answers slowly
      const deadline = new Promise<'failed'>((resolve) => { timer = setTimeout(() => resolve('failed'), TIMEOUT_MS + 1000); });
      const sending = sendNotification({ endpoint: to.endpoint, keys: { p256dh: to.p256dh, auth: to.auth } }, JSON.stringify(msg), {
        vapidDetails: { subject, publicKey, privateKey },
        TTL: TTL_SECONDS,
        urgency: 'normal',
        timeout: TIMEOUT_MS,
      }).then(
        () => 'ok' as const,
        (e: unknown) => (e instanceof WebPushError && (e.statusCode === 404 || e.statusCode === 410) ? 'gone' as const : 'failed' as const),
      );
      try {
        return await Promise.race([sending, deadline]);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
