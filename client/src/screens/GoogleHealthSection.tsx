import { useEffect, useState } from 'react';
import { api } from '../api';
import { googleHealthLine } from '../googleHealth';
import { useStore } from '../store';
import type { GoogleHealthStatus } from '../types';

const message = (e: unknown) => (e instanceof Error ? e.message : 'erreur');

/** Settings: the Google account the body weight is read from, the state of the import, and the way out. */
export function GoogleHealthSection() {
  const { refreshBoot, notify } = useStore();
  const [status, setStatus] = useState<GoogleHealthStatus | null>(null);
  const [busy, setBusy] = useState<'sync' | 'leave' | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api.googleHealth().then((s) => alive && setStatus(s)).catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const run = async (what: 'sync' | 'leave', call: () => Promise<GoogleHealthStatus>) => {
    setBusy(what);
    setFailure(null);
    try {
      const before = status?.imported ?? 0;
      const next = await call();
      setStatus(next);
      // the latest weight shown elsewhere, and the hint of the body-weight block, follow
      await refreshBoot().catch(() => {});
      if (what === 'leave') notify('Google Health est déconnecté. Tes pesées restent.');
      else if (!next.lastError) notify(next.imported > before ? 'Poids importé.' : 'Rien de nouveau dans Google Health.');
    } catch (e) {
      setFailure(message(e));
    } finally {
      setBusy(null);
    }
  };

  if (!status) return null;

  const problem = failure ?? status.lastError;

  return (
    <section className="surface-block garmin" id="google-health">
      <h3>Google Health</h3>
      {!status.available ? (
        <p className="muted">L’import du poids depuis Google Health n’est pas installé sur ce serveur.</p>
      ) : status.connected ? (
        <>
          <p>Ton poids arrive tout seul depuis Google Health.</p>
          <p className="muted" role="status">
            {googleHealthLine(status)}
          </p>
          {problem && <p className="garmin-problem">{problem}</p>}
          <div className="garmin-actions">
            <button type="button" className="btn" disabled={busy !== null} onClick={() => void run('sync', api.googleHealthSync)}>
              {busy === 'sync' ? 'Import…' : 'Importer maintenant'}
            </button>
            <button type="button" className="btn btn-quiet btn-sm" disabled={busy !== null} onClick={() => void run('leave', api.googleHealthLeave)}>
              Déconnecter
            </button>
          </div>
          <p className="muted garmin-note">Une pesée par jour, la dernière. Un poids que tu notes toi-même n’est jamais remplacé, et toi seul vois ton poids.</p>
        </>
      ) : (
        <>
          <p className="muted">Connecte ton compte Google pour que ton poids arrive tout seul, sans le noter. Trainerr ne lit que tes pesées, et toi seul les vois.</p>
          {problem && <p className="garmin-problem">{problem}</p>}
          <div className="garmin-actions">
            <a className="btn" href="/api/google-health/connect">
              Connecter Google Health
            </a>
          </div>
        </>
      )}
    </section>
  );
}
