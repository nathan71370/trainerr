import { useEffect, useState } from 'react';
import { api } from '../api';
import { googleHealthLine } from '../googleHealth';
import { useStore } from '../store';
import type { GoogleHealthStatus } from '../types';

const message = (e: unknown) => (e instanceof Error ? e.message : 'erreur');

/** Settings → « Google Health »: the Google account the body weight is read from, the state of the import, and the way out. `onStatus`: for the menu. */
export function GoogleHealthSection({ onStatus }: { onStatus?: (status: GoogleHealthStatus) => void }) {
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

  const available = status?.available;
  const connected = status?.connected;
  useEffect(() => {
    if (status) onStatus?.(status);
  }, [available, connected]);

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
    <section className="surface-block garmin">
      {!status.available ? (
        <p className="muted">L’import du poids depuis Google Health n’est pas installé sur ce serveur.</p>
      ) : status.connected ? (
        <>
          <p role="status">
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
          <p className="muted garmin-note">Une pesée par jour, la dernière. Un poids que tu notes toi-même n’est jamais remplacé.</p>
        </>
      ) : (
        <>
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
