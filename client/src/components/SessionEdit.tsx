import { useState } from 'react';
import type { SessionDetail, SessionSet } from '../types';

export interface SetDraft {
  /** repetitions or seconds, as typed */
  value: string;
  /** kilograms, as typed; empty = no load */
  weight: string;
}

export type SetChange = { id: number; reps?: number; seconds?: number; weight: number | null };

const typed = (n: number | null) => (n === null ? '' : String(n).replace('.', ','));

export const draftOf = (s: SessionSet): SetDraft => ({ value: typed(s.seconds !== null ? s.seconds : s.reps), weight: typed(s.weight) });

/**
 * What to send for the sets that changed, or the sentence saying what is wrong.
 * A comma or a dot both work for the load; an empty load means bodyweight.
 */
export function changesOf(sets: SessionSet[], drafts: SetDraft[]): SetChange[] | string {
  const out: SetChange[] = [];
  for (let i = 0; i < sets.length; i++) {
    const s = sets[i];
    const d = drafts[i];
    const timed = s.seconds !== null;
    const v = d.value.trim();
    if (!/^\d{1,5}$/.test(v) || Number(v) > (timed ? 36000 : 1000)) return `${s.exerciseName} : ${timed ? 'durée' : 'nombre de répétitions'} à corriger.`;
    const w = d.weight.trim().replace(',', '.');
    if (w !== '' && (!/^\d{1,4}(\.\d{1,2})?$/.test(w) || Number(w) > 1000)) return `${s.exerciseName} : charge à corriger.`;
    const value = Number(v);
    const weight = w === '' || Number(w) === 0 ? null : Number(w);
    if (value === (timed ? s.seconds : s.reps) && weight === s.weight) continue;
    if (s.id === undefined) return 'Recharge la page pour modifier cette séance.';
    out.push(timed ? { id: s.id, seconds: value, weight } : { id: s.id, reps: value, weight });
  }
  return out;
}

/** Correcting a finished session: one line per set, repetitions (or seconds) and load. */
export function SessionEdit({ detail, onSave, onCancel }: { detail: SessionDetail; onSave: (changes: SetChange[]) => Promise<void>; onCancel: () => void }) {
  const [drafts, setDrafts] = useState<SetDraft[]>(() => detail.sets.map(draftOf));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const edit = (i: number, patch: Partial<SetDraft>) => setDrafts((all) => all.map((d, j) => (j === i ? { ...d, ...patch } : d)));

  const save = async () => {
    const changes = changesOf(detail.sets, drafts);
    if (typeof changes === 'string') {
      setError(changes);
      return;
    }
    if (changes.length === 0) {
      onCancel();
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSave(changes);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'erreur');
      setSaving(false);
    }
  };

  // sets in their order, a heading each time the exercise changes
  let n = 0;
  return (
    <form
      className="session-edit"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      {detail.sets.map((s, i) => {
        const first = i === 0 || detail.sets[i - 1].exerciseName !== s.exerciseName;
        n = first ? 1 : n + 1;
        const timed = s.seconds !== null;
        const what = `${s.exerciseName}, série ${n}`;
        return (
          <div key={s.id ?? i}>
            {first && <h4>{s.exerciseName}</h4>}
            <div className="set-edit">
              <span className="muted num">Série {n}</span>
              <label>
                <input className="field num" inputMode="numeric" value={drafts[i].value} onChange={(e) => edit(i, { value: e.target.value })} aria-label={`${what} : ${timed ? 'secondes' : 'répétitions'}`} />
                <small>{timed ? 's' : 'reps'}</small>
              </label>
              <label>
                <input className="field num" inputMode="decimal" value={drafts[i].weight} placeholder="–" onChange={(e) => edit(i, { weight: e.target.value })} aria-label={`${what} : charge en kilos`} />
                <small>kg</small>
              </label>
            </div>
          </div>
        );
      })}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 14, gap: 8 }}>
        <button type="button" className="btn btn-quiet btn-sm" onClick={onCancel} disabled={saving}>
          Annuler
        </button>
        <button type="submit" className="btn btn-sm" disabled={saving}>
          {saving ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </div>
    </form>
  );
}
