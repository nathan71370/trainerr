import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../api';
import { renphoAutoText, renphoStateText, RENPHO_AUTO_CHOICES, RENPHO_CONNECT_SIGNS_OUT, RENPHO_UNAVAILABLE } from '../renpho';
import { useStore } from '../store';
import { Confirm } from '../components/ui';
import type { RenphoAuto, RenphoStatus } from '../types';

const message = (e: unknown) => (e instanceof Error ? e.message : 'erreur');

/**
 * Settings → « Balance Renpho »: the Renpho account the scale's measurements are read from, the state of the import, how
 * often the server reads by itself, and the way out. `onStatus`: for the menu.
 */
export function RenphoSection({ onStatus }: { onStatus?: (status: RenphoStatus) => void }) {
  const { refreshBoot, notify } = useStore();
  const [status, setStatus] = useState<RenphoStatus | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'connect' | 'sync' | 'leave' | 'auto' | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api.renpho().then((s) => alive && setStatus(s)).catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const available = status?.available;
  const connected = status?.connected;
  useEffect(() => {
    if (status) onStatus?.(status);
  }, [available, connected]);

  const run = async (what: 'connect' | 'sync' | 'leave', call: () => Promise<RenphoStatus>, done: (next: RenphoStatus) => void) => {
    setBusy(what);
    setFailure(null);
    try {
      const next = await call();
      setStatus(next);
      // the latest weight shown elsewhere follows
      await refreshBoot().catch(() => {});
      done(next);
    } catch (e) {
      setFailure(message(e));
    } finally {
      setBusy(null);
    }
  };

  const onConnect = async (e: FormEvent) => {
    e.preventDefault();
    const login = email.trim();
    const secret = password;
    // the password is never kept in the page longer than the call, whatever the outcome
    setPassword('');
    await run('connect', () => api.renphoConnect(login, secret), (next) => {
      setEmail('');
      if (!next.lastError) notify('Balance Renpho reliée.');
    });
  };

  const onAuto = async (auto: RenphoAuto) => {
    setBusy('auto');
    setFailure(null);
    try {
      setStatus(await api.renphoAuto(auto));
    } catch (e) {
      setFailure(message(e));
    } finally {
      setBusy(null);
    }
  };

  if (!status) return null;

  const problem = failure ?? (status.connected ? null : status.lastError);

  return (
    <section className="surface-block garmin">
      {!status.available ? (
        <p className="muted">{RENPHO_UNAVAILABLE}</p>
      ) : status.connected ? (
        <>
          <p role="status" className={status.lastError ? 'garmin-problem' : undefined}>
            {renphoStateText(status)}
          </p>
          {failure && <p className="garmin-problem">{failure}</p>}
          <div className="group renpho-auto">
            <span id="renpho-auto">Lecture automatique</span>
            <div className="seg ai-seg ai-seg-3" role="group" aria-labelledby="renpho-auto">
              {RENPHO_AUTO_CHOICES.map((c) => (
                <button key={c.value} type="button" aria-pressed={status.auto === c.value} disabled={busy !== null} onClick={() => status.auto !== c.value && void onAuto(c.value)}>
                  {c.label}
                </button>
              ))}
            </div>
            <p className="muted garmin-note">{renphoAutoText(status.auto)}</p>
          </div>
          <div className="garmin-actions">
            <button
              type="button"
              className="btn"
              disabled={busy !== null}
              onClick={() => void run('sync', api.renphoSync, (next) => !next.lastError && notify('Mesures à jour.'))}
            >
              {busy === 'sync' ? 'Synchronisation…' : 'Synchroniser'}
            </button>
            <button
              type="button"
              className="btn btn-quiet btn-sm"
              disabled={busy !== null}
              onClick={() => void run('leave', () => api.renphoLeave(false), () => notify('Balance déliée. Tes mesures restent.'))}
            >
              Délier
            </button>
            {busy === null && (
              <Confirm
                label="Délier et effacer les mesures"
                confirmLabel="Confirmer : effacer les mesures"
                className="btn btn-quiet btn-sm danger"
                onConfirm={() => void run('leave', () => api.renphoLeave(true), () => notify('Balance déliée. Mesures effacées.'))}
              />
            )}
          </div>
        </>
      ) : (
        <form className="garmin-form" onSubmit={(e) => void onConnect(e)}>
          <label>
            <span>E-mail du compte Renpho</span>
            <input className="field" type="email" autoComplete="username" autoCapitalize="off" spellCheck={false} maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label>
            <span>Mot de passe Renpho</span>
            <input className="field" type="password" autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={200} value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <p className="muted garmin-note">Lien non officiel : il peut cesser de marcher sans prévenir. Ton mot de passe est gardé chiffré sur le serveur. {RENPHO_CONNECT_SIGNS_OUT}</p>
          {problem && (
            <p className="garmin-problem" role="alert">
              {problem}
            </p>
          )}
          <div className="garmin-actions">
            <button type="submit" className="btn" disabled={busy !== null || email.trim() === '' || password === ''}>
              {busy === 'connect' ? 'Connexion…' : 'Relier'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
