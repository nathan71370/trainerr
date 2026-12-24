import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { api, localDate } from '../api';
import { plural } from '../format';
import { memberLine, RANK_KEYS, RANK_LABELS, rankFigure, rankLine, rankValue, streakLabel, weekRangeLabel, weekRanking, type RankKey } from '../members';
import type { Member } from '../types';

/** What the ranking was last sorted by, kept on the device. */
const RANK_BY_KEY = 'trainerr.rankBy';
function storedRankBy(): RankKey {
  try {
    const v = localStorage.getItem(RANK_BY_KEY);
    return (RANK_KEYS as readonly string[]).includes(v ?? '') ? (v as RankKey) : 'xp';
  } catch {
    return 'xp';
  }
}

/**
 * « Membres » segment of the Fil screen: the ranking of the current week (sessions, XP, records beaten; it starts
 * again every Monday), everyone included, oneself too (« toi »). A row opens the member's page.
 */
export function Members() {
  const boot = useStore((s) => s.boot)!;
  const go = useStore((s) => s.go);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [by, setBy] = useState<RankKey>(storedRankBy);
  const pick = (k: RankKey) => {
    setBy(k);
    try {
      localStorage.setItem(RANK_BY_KEY, k);
    } catch {
      /* storage unavailable: the choice lasts as long as the screen */
    }
  };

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

  // alone, there is nobody to be ranked against: the plain row
  if (alone) {
    const m = members[0];
    return (
      <>
        <ul className="members">
          {m && (
            <li>
              <MemberRow member={m} me line={memberLine(m)} onOpen={() => go({ name: 'member', id: m.id })} />
            </li>
          )}
        </ul>
        <div className="blank members-alone">Personne d’autre pour l’instant. Les membres apparaîtront ici dès leur première connexion.</div>
      </>
    );
  }

  const { ranked, idle } = weekRanking(members, by);
  // « Du lundi 21 au dimanche 27 déc. »: a short month already ends with its full stop
  const range = weekRangeLabel(localDate());
  return (
    <section className="ranking" aria-labelledby="ranking-title">
      <div className="ranking-head">
        <h2 id="ranking-title">Classement de la semaine</h2>
        <p className="muted num">{range}{range.endsWith('.') ? '' : '.'} Remis à zéro chaque lundi.</p>
      </div>
      <div className="seg ranking-by" role="group" aria-label="Classer par">
        {RANK_KEYS.map((k) => (
          <button key={k} type="button" aria-pressed={by === k} onClick={() => pick(k)}>
            {RANK_LABELS[k]}
          </button>
        ))}
      </div>
      {ranked.length === 0 ? (
        <div className="blank ranking-empty">Personne ne s’est encore entraîné cette semaine. La première séance prend la tête.</div>
      ) : (
        <ol className="members">
          {ranked.map(({ rank, member: m }) => (
            <li key={m.id}>
              <MemberRow member={m} me={m.id === boot.me.id} rank={rank} leads={rank === 1 && rankValue(m, by) > 0} figure={rankFigure(m, by)} line={rankLine(m, by)} onOpen={() => go({ name: 'member', id: m.id })} />
            </li>
          ))}
        </ol>
      )}
      {idle.length > 0 && (
        <>
          <h3 className="ranking-idle">Pas encore cette semaine</h3>
          <ul className="members">
            {idle.map((m) => (
              <li key={m.id}>
                <MemberRow member={m} me={m.id === boot.me.id} line={streakLabel(m.streakWeeks) ?? (m.sessions > 0 ? `${plural(m.sessions, 'séance')} au total` : 'Aucune séance pour l’instant')} onOpen={() => go({ name: 'member', id: m.id })} />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** A member's row; with a `rank`, a row of the ranking: its place on the left (in yellow for who `leads` with something earned) and the figure it is ranked on on the right. */
function MemberRow({ member: m, me, rank, leads = false, figure, line, onOpen }: { member: Member; me: boolean; rank?: number; leads?: boolean; figure?: string; line: string; onOpen: () => void }) {
  return (
    <button type="button" className={`member-row${rank === undefined ? '' : ' ranked'}`} onClick={onOpen}>
      {rank !== undefined && (
        <span className={`member-rank num${leads ? ' first' : ''}`} aria-label={rank === 1 ? '1er' : `${rank}e`}>
          {rank}
        </span>
      )}
      <span className="member-who">
        <b>{m.name}</b>
        {me && <span className="tag">toi</span>}
      </span>
      <span className="member-level num">{figure ?? `niv. ${m.level}`}</span>
      <span className="member-line muted num">{figure === undefined ? line : `niv. ${m.level} · ${line}`}</span>
    </button>
  );
}
