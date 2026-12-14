import { useEffect, useState } from 'react';
import { api, ApiError, localDate } from '../api';
import { useStore } from '../store';
import { plural } from '../format';
import { ofName } from '../account';
import { memberLine } from '../members';
import { LevelBadge, Top } from '../components/ui';
import { FeedCard, useLikes } from '../components/FeedCard';
import { ProgramView, useCopyProgram } from '../components/ProgramView';
import { Stats } from './Stats';
import type { FeedItem, MemberDetail, MemberProgram } from '../types';

type Tab = 'sessions' | 'stats' | 'program';

const TABS: { key: Tab; label: string }[] = [
  { key: 'sessions', label: 'Séances' },
  { key: 'stats', label: 'Stats' },
  { key: 'program', label: 'Programme' },
];

const message = (e: unknown) => (e instanceof ApiError && e.status === 404 ? 'ce membre n’existe pas ou plus' : e instanceof Error ? e.message : 'erreur');

/** A member's page (oneself included): level, then their sessions, their stats or their programme. */
export function MemberPage({ id, tab = 'sessions' }: { id: number; tab?: Tab }) {
  const boot = useStore((s) => s.boot)!;
  const go = useStore((s) => s.go);
  const [detail, setDetail] = useState<MemberDetail | null>(null);
  const [items, setItems] = useState<FeedItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  /** an unknown member (404): retrying would not help */
  const [unknown, setUnknown] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const onLike = useLikes(setItems);
  const mine = id === boot.me.id;

  useEffect(() => {
    let alive = true;
    setDetail(null);
    setError(null);
    setUnknown(false);
    api
      .member(id)
      .then((d) => {
        if (!alive) return;
        setDetail(d);
        setItems(d.recentSessions);
      })
      .catch((e: unknown) => {
        if (!alive) return;
        setUnknown(e instanceof ApiError && e.status === 404);
        setError(message(e));
      });
    return () => {
      alive = false;
    };
  }, [id, attempt]);

  const back = (
    <button type="button" className="back-link" onClick={() => go({ name: 'feed', tab: 'members' })}>
      ‹ Membres
    </button>
  );

  if (error)
    return (
      <>
        {back}
        <Top className="member-top" title="Membre" />
        <div className="blank">
          <p>Impossible de charger cette page : {error}.</p>
          {!unknown && (
            <button className="btn btn-quiet btn-sm" style={{ marginTop: 12 }} onClick={() => setAttempt((n) => n + 1)}>
              Réessayer
            </button>
          )}
        </div>
      </>
    );
  if (!detail)
    return (
      <>
        {back}
        <Top className="member-top" title="Membre" sub="Chargement…" />
      </>
    );

  const { member, profile } = detail;
  return (
    <>
      {back}
      <Top className="member-top" title={member.name} sub={`${mine ? 'C’est toi · ' : ''}${memberLine(member)}`} />
      <LevelBadge profile={profile} wide className="member-badge" />
      <div className="seg member-tabs" role="group" aria-label="Affichage">
        {TABS.map((t) => (
          <button key={t.key} type="button" aria-pressed={tab === t.key} onClick={() => tab !== t.key && go({ name: 'member', id, tab: t.key })}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'sessions' &&
        (items.length === 0 ? (
          <div className="blank">{mine ? 'Ta première séance terminée apparaîtra ici.' : `${member.name} n’a pas encore terminé de séance.`}</div>
        ) : (
          <>
            <ul className="feed">
              {items.map((i) => (
                <FeedCard key={i.id} item={i} today={localDate()} onLike={onLike} hideMember />
              ))}
            </ul>
            {items.length >= 20 && <p className="muted member-note">Les 20 dernières séances. Les stats couvrent tout l’historique.</p>}
          </>
        ))}
      {tab === 'stats' &&
        (profile.sessions === 0 ? (
          <div className="blank">{mine ? 'Tes stats se rempliront dès ta première séance terminée.' : `Pas encore de stats : ${member.name} n’a terminé aucune séance.`}</div>
        ) : (
          <Stats key={id} memberId={id} />
        ))}
      {tab === 'program' && <Program key={id} member={member} mine={mine} />}
    </>
  );
}

/** The member's programme, read-only; another member's can be copied into one's own after a confirmation. */
function Program({ member, mine }: { member: { id: number; name: string }; mine: boolean }) {
  const [program, setProgram] = useState<MemberProgram | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [asking, setAsking] = useState(false);
  /** copied once: the button is gone until the page is left, so a second tap cannot copy it twice */
  const [copied, setCopied] = useState(false);
  const { busy, copy } = useCopyProgram();

  useEffect(() => {
    let alive = true;
    setError(null);
    api
      .memberProgram(member.id)
      .then((p) => alive && setProgram(p))
      .catch((e: unknown) => alive && setError(message(e)));
    return () => {
      alive = false;
    };
  }, [member.id, attempt]);

  if (error)
    return (
      <div className="blank">
        <p>Impossible de charger le programme : {error}.</p>
        <button className="btn btn-quiet btn-sm" style={{ marginTop: 12 }} onClick={() => setAttempt((n) => n + 1)}>
          Réessayer
        </button>
      </div>
    );
  if (!program) return <p className="muted">Chargement…</p>;
  if (program.workouts.length === 0)
    return <div className="blank">{mine ? 'Tu n’as pas encore de programme. Crée ta première séance dans Séances.' : `${member.name} n’a pas encore de programme.`}</div>;

  const count = plural(program.workouts.length, 'séance');
  return (
    <section className="member-program">
      <p className="muted">
        {mine ? `Ton programme : ${count}.` : `Le programme ${ofName(member.name)}${member.name} : ${count}, ses exercices et sa semaine, sans ses charges.`}
      </p>
      <ProgramView program={program} detailed />
      {!mine &&
        (copied ? (
          <p className="muted">Programme copié dans tes séances.</p>
        ) : asking ? (
          <div className="copy-confirm" role="group" aria-label="Confirmer la copie">
            <p>
              Ajouter {program.workouts.length > 1 ? `ses ${count}` : 'sa séance'} à ton programme ? Rien n’est remplacé : {program.workouts.length > 1 ? 'elles s’ajoutent après les tiennes et ne prennent' : 'elle s’ajoute après les tiennes et ne prend'} que tes jours libres. Tu pourras tout changer ensuite.
            </p>
            <div className="welcome-actions">
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() =>
                  void copy(member).then((ok) => {
                    if (!ok) return;
                    setAsking(false);
                    setCopied(true);
                  })
                }
              >
                {busy ? 'Copie…' : 'Oui, copier'}
              </button>
              <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => setAsking(false)}>
                Annuler
              </button>
            </div>
          </div>
        ) : (
          <div className="welcome-actions">
            <button type="button" className="btn" onClick={() => setAsking(true)}>
              Copier ce programme
            </button>
          </div>
        ))}
    </section>
  );
}
