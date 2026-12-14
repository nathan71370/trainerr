import { useEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../api';

/**
 * Dumbbell, 20×20 like the menu icons: a bar, two plates each side. `filled`: the plates take the colour of what is
 * earned (--score), the outline stays in currentColor.
 */
export function Dumbbell({ filled = false, size = 24 }: { filled?: boolean; size?: number }) {
  const fill = filled ? 'var(--score)' : 'none';
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 10h4" />
      <rect x="1.6" y="6.4" width="3" height="7.2" rx="1.1" fill={fill} />
      <rect x="4.6" y="3.4" width="3.4" height="13.2" rx="1.2" fill={fill} />
      <rect x="12" y="3.4" width="3.4" height="13.2" rx="1.2" fill={fill} />
      <rect x="15.4" y="6.4" width="3" height="7.2" rx="1.1" fill={fill} />
    </svg>
  );
}

/**
 * Like of a session: the dumbbell (outline / filled) and the count next to it (hidden at 0), which opens the list
 * of who liked. On one's own session the dumbbell is disabled: only the count works.
 * `onLike(liked)`: the parent updates at once and rolls back on failure (see `useLikes` in FeedCard).
 */
export function LikeButton({ id, likes, liked, mine, onLike }: { id: number; likes: number; liked: boolean; mine: boolean; onLike: (liked: boolean) => void }) {
  const [showLikers, setShowLikers] = useState(false);
  // the little spring only when liked here, not on every card already liked
  const [bump, setBump] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const label = mine ? 'Ta séance : tu ne peux pas l’aimer' : liked ? 'Je n’aime plus' : 'J’aime';
  return (
    <div className="like">
      <button type="button" className={`like-toggle${bump && liked ? ' bump' : ''}`} aria-pressed={mine ? undefined : liked} aria-label={label} title={label}
        disabled={mine}
        onClick={() => {
          setBump(!liked);
          onLike(!liked);
        }}
      >
        <Dumbbell filled={liked && !mine} />
      </button>
      {likes > 0 && (
        <button type="button" ref={opener} className="like-count num" aria-label={`${likes} j’aime : voir qui`} onClick={() => setShowLikers(true)}>
          {likes}
        </button>
      )}
      {showLikers && <Likers id={id} opener={opener} onClose={() => setShowLikers(false)} />}
    </div>
  );
}

const Cross = () => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <path d="m3 3 10 10M13 3 3 13" />
  </svg>
);

/** Inkrr dialog (pop-wrap), on the body: names of the members who liked the session. */
function Likers({ id, opener, onClose }: { id: number; opener: RefObject<HTMLButtonElement | null>; onClose: () => void }) {
  const [names, setNames] = useState<{ id: number; name: string }[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const panel = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    let alive = true;
    api
      .likers(id)
      .then((r) => alive && setNames(r))
      .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : 'erreur'));
    return () => {
      alive = false;
    };
  }, [id]);

  // modal behaviour: focus goes in, Tab stays inside, Escape closes, focus goes back to the count button
  useEffect(() => {
    const before = (opener.current ?? document.activeElement) as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close.current();
        return;
      }
      if (e.key !== 'Tab' || !panel.current) return;
      const items = Array.from(panel.current.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'));
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!first || !panel.current.contains(active) || (e.shiftKey && (active === first || active === panel.current))) {
        e.preventDefault();
        (e.shiftKey ? last : first)?.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      before?.focus();
    };
  }, [opener]);

  // on the body: the card's layers (name and like above the card's button) must not cover the dialog
  return createPortal(
    <div className="pop-wrap">
      <button type="button" className="sheet-scrim" aria-label="Fermer" onClick={onClose} />
      <section className="pop likers" ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Qui a aimé">
        <button type="button" className="sheet-close" onClick={onClose} aria-label="Fermer">
          <Cross />
        </button>
        <h2>Qui a aimé</h2>
        {error ? (
          <p className="muted">Impossible de charger la liste : {error}</p>
        ) : !names ? (
          <p className="muted">Chargement…</p>
        ) : names.length === 0 ? (
          <p className="muted">Plus personne.</p>
        ) : (
          <ul>
            {names.map((n) => (
              <li key={n.id}>{n.name}</li>
            ))}
          </ul>
        )}
      </section>
    </div>,
    document.body,
  );
}
