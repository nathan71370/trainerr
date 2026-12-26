import { useState } from 'react';
import { MAX_SPRINGS, type SessionDetail, type SessionSet } from '../types';

export interface SetDraft {
  /** repetitions, seconds or (the bike) minutes, as typed */
  value: string;
  /** kilograms, as typed; empty = no load */
  weight: string;
  /** a set on springs only: springs, as typed; empty = not set */
  springs?: string;
}

/** `springs` only on a set on springs: a number, or null to clear it */
export type SetChange = { id: number; reps?: number; seconds?: number; weight: number | null; springs?: number | null };

const typed = (n: number | null) => (n === null ? '' : String(n).replace('.', ','));

/** A set on springs edits springs where a kilogram set edits kilograms (a set from before the discipline: by its springs). */
const onSprings = (s: SessionSet) => s.discipline === 'pilates' || s.springs !== null;
/** The bike: its duration is edited in whole minutes. */
const inMinutes = (s: SessionSet) => s.discipline === 'cardio' && s.seconds !== null;
const minutesOf = (seconds: number) => Math.round(seconds / 60);

export const draftOf = (s: SessionSet): SetDraft => {
  const value = typed(inMinutes(s) ? minutesOf(s.seconds!) : s.seconds !== null ? s.seconds : s.reps);
  return onSprings(s) ? { value, weight: '', springs: typed(s.springs) } : { value, weight: typed(s.weight) };
};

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
    const minutes = inMinutes(s);
    const v = d.value.trim();
    if (!/^\d{1,5}$/.test(v) || Number(v) > (minutes ? 600 : timed ? 36000 : 1000)) return `${s.exerciseName} : ${timed ? 'durée' : 'nombre de répétitions'} à corriger.`;
    if (onSprings(s)) {
      const sp = (d.springs ?? '').trim();
      if (sp !== '' && (!/^\d$/.test(sp) || Number(sp) > MAX_SPRINGS)) return `${s.exerciseName} : ressorts à corriger (0 à ${MAX_SPRINGS}).`;
      const value = Number(v);
      const springs = sp === '' ? null : Number(sp);
      if (value === (timed ? s.seconds : s.reps) && springs === s.springs) continue;
      if (s.id === undefined) return 'Recharge la page pour modifier cette séance.';
      out.push(timed ? { id: s.id, seconds: value, weight: null, springs } : { id: s.id, reps: value, weight: null, springs });
      continue;
    }
    const w = d.weight.trim().replace(',', '.');
    if (w !== '' && (!/^\d{1,4}(\.\d{1,2})?$/.test(w) || Number(w) > 1000)) return `${s.exerciseName} : charge à corriger.`;
    const weight = w === '' || Number(w) === 0 ? null : Number(w);
    // the bike: unchanged as long as the minutes shown are, so a ride of 19 min 50 s is not rounded by a save
    const unchanged = minutes ? Number(v) === minutesOf(s.seconds!) : Number(v) === (timed ? s.seconds : s.reps);
    if (unchanged && weight === s.weight) continue;
    const value = minutes ? (unchanged ? s.seconds! : Number(v) * 60) : Number(v);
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
        const minutes = inMinutes(s);
        const springs = onSprings(s);
        const what = `${s.exerciseName}, série ${n}`;
        return (
          <div key={s.id ?? i}>
            {first && <h4>{s.exerciseName}</h4>}
            <div className={springs ? 'set-edit on-springs' : 'set-edit'}>
              <span className="muted num">Série {n}</span>
              <label>
                <input className="field num" inputMode="numeric" value={drafts[i].value} onChange={(e) => edit(i, { value: e.target.value })} aria-label={`${what} : ${minutes ? 'minutes' : timed ? 'secondes' : 'répétitions'}`} />
                <small>{minutes ? 'min' : timed ? 's' : 'reps'}</small>
              </label>
              {springs ? (
                <label>
                  <input className="field num" inputMode="numeric" value={drafts[i].springs ?? ''} placeholder="–" onChange={(e) => edit(i, { springs: e.target.value })} aria-label={`${what} : ressorts, de 0 à ${MAX_SPRINGS}`} />
                  <small>ressorts</small>
                </label>
              ) : (
                !minutes && (
                  <label>
                    <input className="field num" inputMode="decimal" value={drafts[i].weight} placeholder="–" onChange={(e) => edit(i, { weight: e.target.value })} aria-label={`${what} : charge en kilos`} />
                    <small>kg</small>
                  </label>
                )
              )}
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
