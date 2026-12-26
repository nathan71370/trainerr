import { Fragment, useCallback, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { api } from '../api';
import { useStore } from '../store';
import { applyLike, relativeDay } from '../feed';
import { fmtDuration, plural } from '../format';
import { fmtInt } from '../stats';
import type { FeedItem, SessionDetail } from '../types';
import { LikeButton } from './LikeButton';
import { SessionSets } from './SessionSets';

/**
 * Likes of a list of feed items: shown at once (count ±1), then the server's count; rolled back on failure.
 * One request at a time per session: a second tap during the first is ignored.
 */
export function useLikes(setItems: Dispatch<SetStateAction<FeedItem[]>>): (id: number, liked: boolean) => void {
  const notify = useStore((s) => s.notify);
  const pending = useRef(new Set<number>());
  return useCallback(
    (id: number, liked: boolean) => {
      if (pending.current.has(id)) return;
      pending.current.add(id);
      setItems((xs) => applyLike(xs, id, liked));
      (liked ? api.like(id) : api.unlike(id))
        .then((r) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, liked: r.liked, likes: r.likes } : x))))
        .catch((e: unknown) => {
          setItems((xs) => applyLike(xs, id, !liked));
          notify(e instanceof Error ? e.message : 'erreur', true);
        })
        .finally(() => pending.current.delete(id));
    },
    [setItems, notify],
  );
}

/**
 * « 42 min », « 21 séries », « 3 450 kg », « +260 XP », shown joined by « · ». No volume without weights; then a
 * session with Pilates or the bike says its exercises instead (« 6 exercices »), a strength one nothing.
 */
export function feedFigures(i: Pick<FeedItem, 'durationSeconds' | 'setsDone' | 'volume' | 'xp' | 'exercises' | 'strengthOnly'>): string[] {
  const third = i.volume > 0 ? `${fmtInt(i.volume)} kg` : i.strengthOnly === false ? plural(i.exercises, 'exercice') : '';
  return [fmtDuration(i.durationSeconds), plural(i.setsDone, 'série'), third, `+${i.xp} XP`].filter(Boolean);
}

/**
 * A finished session in a list (the feed, a member's page). The card opens and closes its sets on a tap; the
 * member's name (to their page) and the like are separate buttons, siblings of the card's button, not inside it.
 * `hideMember`: on a member's own page the name is already the title. `initialDetail`: shown open (link from a
 * notification).
 */
export function FeedCard({
  item,
  today,
  onLike,
  hideMember = false,
  initialDetail,
}: {
  item: FeedItem;
  /** local YYYY-MM-DD */
  today: string;
  onLike: (id: number, liked: boolean) => void;
  hideMember?: boolean;
  initialDetail?: SessionDetail;
}) {
  const go = useStore((s) => s.go);
  const [open, setOpen] = useState(!!initialDetail);
  const [detail, setDetail] = useState<SessionDetail | null>(initialDetail ?? null);
  const [error, setError] = useState<string | null>(null);

  const toggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    if (detail) return;
    setError(null);
    api
      .session(item.id)
      .then(setDetail)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'erreur'));
  };

  const day = relativeDay(item.date, today);
  const records = item.records > 1 ? `${item.records} records` : 'Record';
  return (
    <li className="feed-card">
      <div className="feed-main">
        <div className="feed-who">
          {!hideMember && (
            <button type="button" className="feed-member" onClick={() => go({ name: 'member', id: item.member.id })}>
              {item.member.name}
            </button>
          )}
          <span className="muted">
            {!hideMember && item.member.level > 0 && <>niv. {item.member.level} · </>}
            {day}
          </span>
        </div>
        <button type="button" className="feed-open" aria-expanded={open} onClick={toggle}>
          <b>{item.workoutName}</b>
          <span className="muted num">
            {feedFigures(item).map((f, k) => (
              <Fragment key={k}>
                {k > 0 && ' · '}
                <span>{f}</span>
              </Fragment>
            ))}
          </span>
        </button>
        {item.records > 0 && <span className="tag progression feed-record">{records}</span>}
        <LikeButton id={item.id} likes={item.likes} liked={item.liked} mine={item.mine} onLike={(liked) => onLike(item.id, liked)} />
      </div>
      {open && (
        <div className="detail">
          {error ? <p className="muted">Impossible de charger les séries : {error}</p> : !detail ? <p className="muted">Chargement…</p> : <SessionSets detail={detail} />}
        </div>
      )}
    </li>
  );
}
