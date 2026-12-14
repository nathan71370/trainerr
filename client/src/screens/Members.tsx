import { useEffect, useState } from 'react';
import { api } from '../api';
import { useStore } from '../store';
import { memberLine } from '../members';
import type { Member } from '../types';

/** « Membres » segment of the Fil screen: everyone, oneself included (« toi »), in the server's order. */
export function Members() {
  const boot = useStore((s) => s.boot)!;
  const go = useStore((s) => s.go);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setError(null);
    api
      .members()
      .then((m) => alive && setMembers(m))
      .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : 'erreur'));
    return () => {
      alive = false;
    };
  }, [attempt]);

  if (error)
    return (
      <div className="blank">
        <p>Impossible de charger les membres : {error}</p>
        <button className="btn btn-quiet btn-sm" style={{ marginTop: 12 }} onClick={() => setAttempt((n) => n + 1)}>
          Réessayer
        </button>
      </div>
    );
  if (!members) return <p className="muted">Chargement…</p>;
  // the list always holds oneself; alone, say so rather than show a list of one
  const alone = members.length <= 1;

  return (
    <>
      <ul className="members">
        {members.map((m) => {
          const me = m.id === boot.me.id;
          return (
            <li key={m.id}>
              <button type="button" className="member-row" onClick={() => go({ name: 'member', id: m.id })}>
                <span className="member-who">
                  <b>{m.name}</b>
                  {me && <span className="tag">toi</span>}
                </span>
                <span className="member-level num">niv. {m.level}</span>
                <span className="member-line muted num">{memberLine(m)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {alone && <div className="blank members-alone">Personne d’autre pour l’instant. Les membres apparaîtront ici dès leur première connexion.</div>}
    </>
  );
}
