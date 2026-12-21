import { useState } from 'react';
import { api } from '../api';
import { useStore } from '../store';
import { fmtDuration, fmtLongDate, fmtShortDate, plural } from '../format';
import { Confirm, Top } from '../components/ui';
import { SessionSets } from '../components/SessionSets';
import { SessionEdit } from '../components/SessionEdit';
import { BodyWeightBlock } from '../components/BodyWeightBlock';
import type { Bootstrap, SessionDetail } from '../types';

/** « 12 séances · 2 140 XP · 480 min d’effort » */
export function historySub(boot: Bootstrap): string {
  const totalMinutes = Math.round(boot.recentSessions.reduce((n, s) => n + s.durationSeconds, 0) / 60);
  return `${plural(boot.profile.sessions, 'séance')} · ${boot.profile.totalXp} XP · ${totalMinutes} min d’effort`;
}

/** `embedded`: inside the Fil screen (segment « Moi »), which has the header. */
export function History({ embedded = false }: { embedded?: boolean }) {
  const boot = useStore((s) => s.boot)!;
  const { deleteSession, notify, go, refreshBoot } = useStore();
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [detail, setDetail] = useState<SessionDetail | null>(null);

  const toggle = async (id: number) => {
    if (open === id) {
      setOpen(null);
      setEditing(false);
      return;
    }
    setOpen(id);
    setEditing(false);
    setDetail(null);
    try {
      setDetail(await api.session(id));
    } catch (e) {
      notify(e instanceof Error ? e.message : 'erreur', true);
    }
  };

  return (
    <>
      {!embedded && <Top title="Historique" sub={historySub(boot)} />}
      <button className="week-link" onClick={() => go({ name: 'stats' })}>
        <span>
          <b>Stats</b>
          <span className="muted">Volume, régularité, progression par exercice et bilan de la semaine</span>
        </span>
        <i aria-hidden="true">›</i>
      </button>
      <BodyWeightBlock />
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
                    ) : editing ? (
                      <SessionEdit
                        detail={detail}
                        onCancel={() => setEditing(false)}
                        onSave={async (changes) => {
                          await api.updateSessionSets(s.id, changes);
                          setDetail(await api.session(s.id));
                          setEditing(false);
                          notify('Séance corrigée.');
                          // records, last performances and stats follow the correction
                          void refreshBoot().catch(() => {});
                        }}
                      />
                    ) : (
                      <>
                        <SessionSets detail={detail} />
                        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12, gap: 8, flexWrap: 'wrap' }}>
                          <button className="btn btn-quiet btn-sm" onClick={() => setEditing(true)}>
                            Modifier
                          </button>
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
