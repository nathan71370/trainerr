import { useState } from 'react';
import { api } from '../api';
import { useStore } from '../store';
import { fmtDuration, fmtLongDate, fmtShortDate, fmtWeight, plural } from '../format';
import { Confirm, Top } from '../components/ui';
import type { SessionDetail } from '../types';

export function History() {
  const boot = useStore((s) => s.boot)!;
  const { deleteSession, notify, go } = useStore();
  const [open, setOpen] = useState<number | null>(null);
  const [detail, setDetail] = useState<SessionDetail | null>(null);

  const toggle = async (id: number) => {
    if (open === id) {
      setOpen(null);
      return;
    }
    setOpen(id);
    setDetail(null);
    try {
      setDetail(await api.session(id));
    } catch (e) {
      notify(e instanceof Error ? e.message : 'erreur', true);
    }
  };

  const totalMinutes = Math.round(boot.recentSessions.reduce((n, s) => n + s.durationSeconds, 0) / 60);

  return (
    <>
      <Top title="Historique" sub={<>{plural(boot.profile.sessions, 'séance')} · {boot.profile.totalXp} XP · {totalMinutes} min d’effort</>} />
      <button className="week-link" onClick={() => go({ name: 'stats' })}>
        <span>
          <b>Stats</b>
          <span className="muted">Volume, régularité, progression par exercice et bilan de la semaine</span>
        </span>
        <i aria-hidden="true">›</i>
      </button>
      {boot.recentSessions.length === 0 ? (
        <div className="blank">Aucune séance terminée pour l’instant. Lance celle d’aujourd’hui depuis l’accueil.</div>
      ) : (
        <ul className="sessions">
          {boot.recentSessions.map((s) => {
            const d = fmtShortDate(s.date);
            const isOpen = open === s.id;
            return (
              <li key={s.id} className="openable">
                <button className="session-row" onClick={() => void toggle(s.id)} aria-expanded={isOpen}>
                  <span className="when num">
                    <b>{d.day}</b>
                    {d.month}
                  </span>
                  <span>
                    {s.workoutName}
                    <br />
                    <span className="muted num small">
                      {fmtLongDate(s.date)} · {plural(s.setsDone, 'série')} · {fmtDuration(s.durationSeconds)}
                    </span>
                  </span>
                  <span className="xp num">+{s.xp}</span>
                </button>
                {isOpen && (
                  <div className="detail">
                    {!detail || detail.id !== s.id ? (
                      <p className="muted">Chargement…</p>
                    ) : (
                      <>
                        <table>
                          <tbody>
                            {groupSets(detail).map((g) => (
                              <tr key={g.name}>
                                <td>{g.name}</td>
                                <td className="num">{g.values.join(' · ')}{g.weight ? ` @ ${fmtWeight(g.weight)}` : ''}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
                          <Confirm
                            label="Supprimer cette séance"
                            confirmLabel="Confirmer la suppression"
                            className="btn btn-quiet btn-sm danger"
                            onConfirm={() => {
                              void deleteSession(s.id).then(() => {
                                setOpen(null);
                                notify('Séance supprimée.');
                              });
                            }}
                          />
                        </div>
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function groupSets(d: SessionDetail): { name: string; values: string[]; weight: number | null }[] {
  const out: { name: string; values: string[]; weight: number | null }[] = [];
  for (const s of d.sets) {
    let g = out.find((x) => x.name === s.exerciseName);
    if (!g) {
      g = { name: s.exerciseName, values: [], weight: s.weight };
      out.push(g);
    }
    g.values.push(s.seconds !== null ? `${s.seconds} s` : String(s.reps ?? '–'));
  }
  return out;
}
