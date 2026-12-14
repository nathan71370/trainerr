import { useEffect, useState } from 'react';
import { api } from '../api';
import { useStore } from '../store';
import { fmtLongDate, plural } from '../format';
import { Top } from '../components/ui';
import { ofName } from '../account';
import type { Member, MemberProgram } from '../types';

type Candidate = { member: Member; program: MemberProgram };

const message = (e: unknown) => (e instanceof Error ? e.message : 'erreur');

/** First screen of a member without any workout: copy someone's program or start from scratch. */
export function Welcome() {
  const boot = useStore((s) => s.boot)!;
  const { go, copyProgram, notify } = useStore();
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [listing, setListing] = useState(false);
  const [picked, setPicked] = useState<Candidate | null>(null);
  const [busy, setBusy] = useState(false);

  // the other members who have at least one workout (nobody to copy from without sign-in)
  const shared = boot.authMode === 'oidc';
  const meId = boot.me.id;
  useEffect(() => {
    if (!shared) return;
    let alive = true;
    (async () => {
      const others = (await api.members()).filter((m) => m.id !== meId);
      const programs = await Promise.all(others.map((m) => api.memberProgram(m.id).then((program) => ({ member: m, program }))));
      if (alive) setCandidates(programs.filter((c) => c.program.workouts.length > 0));
    })().catch(() => {});
    return () => {
      alive = false;
    };
  }, [shared, meId]);

  const onCopy = async (c: Candidate) => {
    setBusy(true);
    try {
      await copyProgram(c.member.id);
      notify(`Programme ${ofName(c.member.name)}${c.member.name} copié.`);
    } catch (e) {
      notify(message(e), true);
      setBusy(false);
    }
  };

  return (
    <>
      <Top eyebrow title={fmtLongDate(boot.today.date)} />
      <div className="welcome">
        <h1 className="today-title">{shared ? `Bienvenue, ${boot.me.name}` : 'Bienvenue'}</h1>

        {picked ? (
          <section className="welcome-step">
            <p className="today-sub">
              Le programme {ofName(picked.member.name)}
              <strong>{picked.member.name}</strong> : ses séances et sa semaine, sans ses charges. Tu pourras tout changer ensuite.
            </p>
            <ul className="exlist">
              {picked.program.workouts.map((w) => (
                <li key={w.id}>
                  <span className="name">
                    {w.name}
                    {w.subtitle && <span className="muted"> · {w.subtitle}</span>}
                  </span>
                  <span className="spec num">{plural(w.items.length, 'exercice')}</span>
                </li>
              ))}
            </ul>
            <div className="welcome-actions">
              <button type="button" className="btn" disabled={busy} onClick={() => void onCopy(picked)}>
                {busy ? 'Copie…' : 'Copier ce programme'}
              </button>
              <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => setPicked(null)}>
                Retour
              </button>
            </div>
          </section>
        ) : listing ? (
          <section className="welcome-step">
            <p className="today-sub">De qui veux-tu reprendre le programme ?</p>
            <div className="cards welcome-cards">
              {candidates.map((c) => (
                <button key={c.member.id} type="button" className="card" onClick={() => setPicked(c)}>
                  <h3>{c.member.name}</h3>
                  <span className="meta num">
                    {plural(c.program.workouts.length, 'séance')} au programme · {plural(c.member.sessions, 'séance')} faite{c.member.sessions > 1 ? 's' : ''}
                  </span>
                </button>
              ))}
            </div>
            <div className="welcome-actions">
              <button type="button" className="btn btn-quiet" onClick={() => setListing(false)}>
                Retour
              </button>
            </div>
          </section>
        ) : (
          <section className="welcome-step">
            <p className="today-sub">Pour t’entraîner, il te faut un programme. Comment veux-tu commencer ?</p>
            <div className="cards welcome-cards">
              {candidates.length > 0 && (
                <button type="button" className="card" onClick={() => setListing(true)}>
                  <h3>Copier le programme d’un membre</h3>
                  <span className="meta">Ses séances et sa semaine, à ajuster ensuite.</span>
                </button>
              )}
              <button type="button" className="card" onClick={() => go({ name: 'workout', id: null })}>
                <h3>Partir de zéro</h3>
                <span className="meta">Tu crées ta première séance, exercice par exercice.</span>
              </button>
            </div>
          </section>
        )}
      </div>
    </>
  );
}
