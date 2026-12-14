import { useEffect, useRef, useState } from 'react';
import { api, localDate } from '../api';
import { useStore } from '../store';
import { mergePage } from '../feed';
import { Top } from '../components/ui';
import { FeedCard, useLikes } from '../components/FeedCard';
import { History, historySub } from './History';
import { Members } from './Members';
import type { FeedItem, SessionDetail } from '../types';

type Tab = 'feed' | 'members' | 'mine';

const TABS: { key: Tab; label: string }[] = [
  { key: 'feed', label: 'Fil' },
  { key: 'members', label: 'Membres' },
  { key: 'mine', label: 'Moi' },
];

/** Signed-in mode: the « Fil » tab, three segments: everyone's sessions, the members, one's own history. */
export function Feed({ tab = 'feed', session }: { tab?: Tab; session?: number }) {
  const boot = useStore((s) => s.boot)!;
  const go = useStore((s) => s.go);
  const sub = tab === 'mine' ? historySub(boot) : tab === 'members' ? 'Ceux qui s’entraînent avec toi' : 'Les dernières séances de tout le monde';

  return (
    <>
      <Top title="Fil" sub={sub} />
      <div className="seg feed-tabs" role="group" aria-label="Affichage">
        {TABS.map((t) => (
          <button key={t.key} type="button" aria-pressed={tab === t.key} onClick={() => tab !== t.key && go({ name: 'feed', tab: t.key })}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'feed' && <FeedList session={session} />}
      {tab === 'members' && <Members />}
      {tab === 'mine' && <History embedded />}
    </>
  );
}

/** A session opened from a link, as a feed card (its level is not in the session: taken from the feed when there). */
function itemOf(d: SessionDetail, meId: number, page: FeedItem[], myLevel: number): FeedItem {
  const member = d.member ?? { id: meId, name: '' };
  const level = member.id === meId ? myLevel : page.find((i) => i.member.id === member.id)?.member.level ?? 0;
  return {
    id: d.id,
    member: { ...member, level },
    workoutName: d.workoutName,
    date: d.date,
    finishedAt: d.finishedAt,
    durationSeconds: d.durationSeconds,
    setsDone: d.setsDone,
    volume: Math.round(d.sets.reduce((n, s) => n + (s.reps ?? 0) * (s.weight ?? 0), 0) * 100) / 100,
    xp: d.xp,
    records: d.records ?? 0,
    likes: d.likes ?? 0,
    liked: d.liked ?? false,
    mine: member.id === meId,
  };
}

function FeedList({ session }: { session?: number }) {
  const boot = useStore((s) => s.boot)!;
  const [items, setItems] = useState<FeedItem[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'more' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [opened, setOpened] = useState<SessionDetail | null>(null);
  const [attempt, setAttempt] = useState(0);
  const onLike = useLikes(setItems);
  const today = localDate();
  /** the link's session already reported as gone (said once, not again on a retry) */
  const missing = useRef<number | null>(null);

  useEffect(() => {
    let alive = true;
    setState('loading');
    setError(null);
    // the session of a link is fetched with the first page: shown open at the top, even when older
    Promise.all([api.feed(), session === undefined ? null : api.session(session).catch(() => null)])
      .then(([page, detail]) => {
        if (!alive) return;
        const pinned = detail ? page.items.find((i) => i.id === detail.id) ?? itemOf(detail, boot.me.id, page.items, boot.profile.level) : null;
        if (session !== undefined && !detail && missing.current !== session) {
          missing.current = session;
          useStore.getState().notify('Cette séance n’existe plus.');
        }
        setItems(pinned ? mergePage([pinned], page.items) : page.items);
        setOpened(detail);
        setNext(page.next);
        setState('ready');
      })
      .catch((e: unknown) => {
        if (!alive) return;
        setError(e instanceof Error ? e.message : 'erreur');
        setState('error');
      });
    return () => {
      alive = false;
    };
    // boot changes after every save: the feed is not reloaded for that
  }, [session, attempt]);

  const more = () => {
    if (!next || state !== 'ready') return;
    setState('more');
    api
      .feed(next)
      .then((page) => {
        setItems((xs) => mergePage(xs, page.items));
        setNext(page.next);
        setState('ready');
      })
      .catch((e: unknown) => {
        setState('ready');
        useStore.getState().notify(e instanceof Error ? e.message : 'erreur', true);
      });
  };

  if (state === 'loading') return <p className="muted">Chargement…</p>;
  if (state === 'error')
    return (
      <div className="blank">
        <p>Impossible de charger le fil : {error}</p>
        <button className="btn btn-quiet btn-sm" style={{ marginTop: 12 }} onClick={() => setAttempt((n) => n + 1)}>
          Réessayer
        </button>
      </div>
    );
  if (items.length === 0) return <div className="blank">Personne n’a encore terminé de séance. À toi d’ouvrir le bal.</div>;

  return (
    <>
      <ul className="feed">
        {items.map((i) => (
          <FeedCard key={i.id} item={i} today={today} onLike={onLike} initialDetail={opened && opened.id === i.id ? opened : undefined} />
        ))}
      </ul>
      {next && (
        <button type="button" className="btn btn-quiet feed-more" onClick={more} disabled={state === 'more'}>
          {state === 'more' ? 'Chargement…' : 'Charger la suite'}
        </button>
      )}
    </>
  );
}
