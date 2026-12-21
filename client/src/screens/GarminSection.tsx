import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../api';
import { garminSummary } from '../garmin';
import type { GarminStatus } from '../types';

const message = (e: unknown) => (e instanceof Error ? e.message : 'erreur');

/** Settings → « Garmin Connect »: the account, upload of the history and state of the uploads. `onStatus`: for the menu. */
export function GarminSection({ onStatus }: { onStatus?: (status: GarminStatus) => void }) {
  const [status, setStatus] = useState<GarminStatus | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api.garmin().then((s) => alive && setStatus(s)).catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const available = status?.available;
  const connected = status?.connected;
  useEffect(() => {
    if (status) onStatus?.(status);
  }, [available, connected]);

  // during an upload, the progress is read again every two seconds
  const running = status?.running ?? false;
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      api.garmin().then(setStatus).catch(() => {});
    }, 2000);
    return () => window.clearInterval(timer);
  }, [running]);

  const run = async (call: () => Promise<GarminStatus>) => {
    setBusy(true);
    setFailure(null);
    try {
      setStatus(await call());
      return true;
    } catch (e) {
      setFailure(message(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const onLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => api.garminLogin(email.trim(), password))) setPassword('');
  };
  const onCode = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => api.garminMfa(code.trim()))) setCode('');
    else void api.garmin().then(setStatus).catch(() => {});
  };

  if (!status) return null;

  const problem = failure ?? status.error;
  const summary = garminSummary(status);

  return (
    <section className="surface-block garmin">
      {!status.available ? (
        <p className="muted">L’envoi vers Garmin n’est pas installé sur ce serveur.</p>
      ) : status.connected ? (
        <>
          <p>
            Compte connecté : <strong>{status.name}</strong>
          </p>
          <p className="muted" role="status">
            {summary.line}
          </p>
          {problem && <p className="garmin-problem">{problem}</p>}
          <div className="garmin-actions">
            {summary.action && (
              <button type="button" className="btn" disabled={busy} onClick={() => void run(api.garminSync)}>
                {summary.action}
              </button>
            )}
            <button type="button" className="btn btn-quiet btn-sm" disabled={busy || status.running} onClick={() => void run(api.garminLogout)}>
              Déconnecter
            </button>
          </div>
          <p className="muted garmin-note">Une séance déjà envoyée ne repart jamais.</p>
        </>
      ) : status.needsMfa ? (
        <form className="garmin-form" onSubmit={(e) => void onCode(e)}>
          <p className="muted">Garmin t’a envoyé un code de vérification.</p>
          <label>
            <span>Code de vérification</span>
            <input className="field" type="text" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
          {problem && <p className="garmin-problem">{problem}</p>}
          <div className="garmin-actions">
            <button type="submit" className="btn" disabled={busy || code.trim() === ''}>
              {busy ? 'Vérification…' : 'Valider le code'}
            </button>
          </div>
        </form>
      ) : (
        <form className="garmin-form" onSubmit={(e) => void onLogin(e)}>
          <label>
            <span>E-mail du compte Garmin</span>
            <input className="field" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label>
            <span>Mot de passe Garmin</span>
            <input className="field" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <p className="muted garmin-note">Ton mot de passe sert une seule fois et n’est pas gardé.</p>
          {problem && <p className="garmin-problem">{problem}</p>}
          <div className="garmin-actions">
            <button type="submit" className="btn" disabled={busy || email.trim() === '' || password === ''}>
              {busy ? 'Connexion…' : 'Connecter Garmin'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
