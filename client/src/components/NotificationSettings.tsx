import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { useStore } from '../store';
import { disablePush, enablePush, isPushOn, pushSupport } from '../push';
import type { Member, NotificationPrefs } from '../types';
import { Toggle } from './ui';

const NEEDS_INSTALL = 'Sur iPhone, ajoute d’abord Trainerr à l’écran d’accueil (Partager → Sur l’écran d’accueil), puis reviens ici.';
const UNSUPPORTED = 'Ce navigateur ne sait pas recevoir de notifications.';
const DENIED = 'Les notifications sont bloquées pour ce site dans ton navigateur.';

type Device = 'checking' | 'on' | 'off';

const message = (e: unknown) => (e instanceof Error ? e.message : 'erreur');
const blocked = () => typeof Notification !== 'undefined' && Notification.permission === 'denied';

/**
 * Settings → « Notifications », signed in and when the server can send: this device's switch, then what notifies (all
 * devices). `onDevice`: whether this device receives them, once known and at each change, for the menu.
 */
export function NotificationSettings({ publicKey, onDevice: tellDevice }: { publicKey: string; onDevice?: (on: boolean) => void }) {
  const boot = useStore((s) => s.boot)!;
  const { setNotifications, notify } = useStore();
  const support = pushSupport();
  const [device, setDevice] = useState<Device>(support === 'ok' ? 'checking' : 'off');
  const [denied, setDenied] = useState(blocked);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [members, setMembers] = useState<Member[] | null>(null);
  // local copy so quick taps do not wait for the reload of each save; one save at a time, in tap order
  const [prefs, setPrefs] = useState<NotificationPrefs>(boot.settings.notifications);
  const queue = useRef<Promise<void>>(Promise.resolve());
  // the members picked, kept while « Tous » is on so going back to « Certains » gives them back
  const picked = useRef<number[]>(Array.isArray(prefs.sessions) ? prefs.sessions : []);

  useEffect(() => {
    let alive = true;
    if (support === 'ok') void isPushOn().then((on) => alive && setDevice(on ? 'on' : 'off'));
    api
      .members()
      .then((m) => alive && setMembers(m.filter((x) => x.id !== boot.me.id)))
      .catch(() => alive && setMembers([]));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (device !== 'checking') tellDevice?.(device === 'on');
  }, [device]);

  const save = (next: NotificationPrefs) => {
    setPrefs(next);
    if (Array.isArray(next.sessions)) picked.current = next.sessions;
    queue.current = queue.current.then(() => setNotifications(next)).catch((e) => {
      // not saved: show what is saved again, not the choice that failed
      setPrefs(useStore.getState().boot?.settings.notifications ?? prefs);
      notify(message(e), true);
    });
  };

  const onDevice = async (want: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      if (want) {
        const r = await enablePush(publicKey);
        setDenied(r === 'denied');
        if (r === 'on') setDevice('on');
        // a dismissed prompt is not an error: the switch just stays off
        else if (r === 'failed' && typeof Notification !== 'undefined' && Notification.permission === 'granted')
          notify('Impossible d’activer les notifications sur cet appareil.', true);
      } else {
        await disablePush();
        setDevice('off');
      }
    } catch (e) {
      notify(message(e), true);
    } finally {
      setBusy(false);
    }
  };

  const onTest = async () => {
    setTesting(true);
    try {
      const { sent } = await api.pushTest();
      notify(sent > 0 ? 'Notification de test envoyée.' : 'Aucun appareil n’a reçu la notification.', sent === 0);
    } catch (e) {
      notify(message(e), true);
    } finally {
      setTesting(false);
    }
  };

  const some = Array.isArray(prefs.sessions) ? prefs.sessions : null;
  const toggleMember = (id: number, on: boolean) => {
    if (!some) return;
    save({ ...prefs, sessions: on ? [...some.filter((x) => x !== id), id] : some.filter((x) => x !== id) });
  };

  return (
    <section className="surface-block notif">
      {support === 'ok' ? (
        <div className="notif-device">
          <Toggle label="Sur cet appareil" value={device === 'on'} onChange={(v) => void onDevice(v)} />
          {device === 'on' && (
            <button type="button" className="btn btn-quiet btn-sm" disabled={testing} onClick={() => void onTest()}>
              {testing ? 'Envoi…' : 'Tester'}
            </button>
          )}
        </div>
      ) : (
        <p className="notif-note">{support === 'needs-install' ? NEEDS_INSTALL : UNSUPPORTED}</p>
      )}
      {support === 'ok' && denied && device !== 'on' && <p className="garmin-problem notif-note">{DENIED}</p>}

      <div className="notif-group">
        <p className="notif-label">Un membre termine une séance</p>
        <div className="seg" role="group" aria-label="Un membre termine une séance">
          <button type="button" aria-pressed={!some} onClick={() => some && save({ ...prefs, sessions: 'all' })}>
            Tous
          </button>
          <button type="button" aria-pressed={!!some} onClick={() => !some && save({ ...prefs, sessions: picked.current })}>
            Certains
          </button>
        </div>
        {some &&
          (members === null ? (
            <p className="muted">Chargement…</p>
          ) : members.length === 0 ? (
            <p className="muted">Personne d’autre ne s’entraîne ici pour l’instant.</p>
          ) : (
            <div className="notif-members">
              {members.map((m) => (
                <Toggle key={m.id} label={m.name} value={some.includes(m.id)} onChange={(on) => toggleMember(m.id, on)} />
              ))}
            </div>
          ))}
      </div>

      <Toggle label="Quelqu’un aime ma séance" value={prefs.likes} onChange={(likes) => save({ ...prefs, likes })} />
      {boot.ai !== null && <Toggle label="Mon bilan de la semaine est prêt" value={prefs.review} onChange={(review) => save({ ...prefs, review })} />}

      <p className="muted hint">Ces choix valent pour tous tes appareils.</p>
    </section>
  );
}
