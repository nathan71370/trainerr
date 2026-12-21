import { useStore } from '../store';
import { changesLabel } from '../ai';

/** « Aujourd’hui »: the weekly review that came by itself, as long as it has suggestions waiting for an answer. */
export function ReviewCard() {
  const review = useStore((s) => s.boot?.aiReview ?? null);
  const configured = useStore((s) => s.boot?.ai?.configured === true);
  const go = useStore((s) => s.go);
  if (!configured || !review || review.trigger !== 'auto' || review.pending === 0) return null;
  return (
    <button type="button" className="review-card" onClick={() => go({ name: 'aiAnalysis' })}>
      <span className="review-card-text">
        <b>Bilan de la semaine</b>
        <span className="muted num">{changesLabel(review.pending)}</span>
      </span>
      <span className="review-card-go" aria-hidden="true">
        ›
      </span>
    </button>
  );
}
