import { useEffect, useState, type FormEvent } from 'react';
import { Select } from '@azrodorza/inkrr/react';
import { api } from '../api';
import { useStore } from '../store';
import { WEEKDAYS } from '../types';
import { deviceTimeZone, REVIEW_HOURS, REVIEW_MODES, REVIEW_NOTES_MAX, reviewBody, reviewChanged, reviewErrorLine, type ReviewMode, type ReviewSettings, type ReviewState } from '../ai';

const message = (e: unknown) => (e instanceof Error ? e.message : 'erreur');
const MODE_OPTIONS = REVIEW_MODES.map((m) => ({ value: m.id, label: m.label }));
const DAY_OPTIONS = WEEKDAYS.map((label, i) => ({ value: String(i), label }));

/**
 * Settings → « Bilan de la semaine », once a key is saved: the weekly review that comes by itself (when, and what the
 * coach has to know). `onSettings`: what is saved, each time it is read or changes, for the menu.
 */
export function AiReviewSettings({ onSettings }: { onSettings?: (settings: ReviewSettings) => void }) {
  const notify = useStore((s) => s.notify);
  // undefined: loading
  const [state, setState] = useState<ReviewState | undefined>(undefined);
  const [form, setForm] = useState<ReviewSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .aiReview()
      .then((s) => {
        if (!alive) return;
        setState(s);
        setForm(s.settings);
      })
      .catch((e: unknown) => alive && setFailure(message(e)));
    return () => {
      alive = false;
    };
  }, []);

  const saved = state?.settings;
  useEffect(() => {
    if (saved) onSettings?.(saved);
  }, [saved]);

  if (!state || !form) {
    return failure ? (
      <section className="surface-block ai">
        <p className="garmin-problem" role="alert">{failure}</p>
      </section>
    ) : null;
  }

  const set = (patch: Partial<ReviewSettings>) => {
    setFailure(null);
    setForm((f) => (f ? { ...f, ...patch } : f));
  };
  const zone = deviceTimeZone();
  const mode = REVIEW_MODES.find((m) => m.id === form.mode)!;

  const onSave = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFailure(null);
    try {
      const next = await api.saveAiReview(reviewBody(form, zone));
      setState(next);
      setForm(next.settings);
      notify(next.settings.mode === 'off' ? 'Enregistré : pas de bilan automatique.' : 'Bilan automatique enregistré.');
    } catch (err) {
      setFailure(message(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="surface-block ai">
    <form className="garmin-form ai-review" onSubmit={(e) => void onSave(e)}>
      <div className="group">
        <span id="ai-review-mode">Quand</span>
        <Select aria-labelledby="ai-review-mode" value={form.mode} options={MODE_OPTIONS} onChange={(v) => set({ mode: v as ReviewMode })} />
        <p className="muted ai-hint">{mode.hint}</p>
      </div>

      {form.mode === 'fixed' && (
        <div className="ai-review-slot">
          <div className="group">
            <span id="ai-review-day">Jour</span>
            <Select aria-labelledby="ai-review-day" value={String(form.weekday)} options={DAY_OPTIONS} onChange={(v) => set({ weekday: Number(v) })} />
          </div>
          <div className="group">
            <span id="ai-review-hour">Heure</span>
            <Select aria-labelledby="ai-review-hour" value={String(form.hour)} options={REVIEW_HOURS} onChange={(v) => set({ hour: Number(v) })} />
          </div>
          <p className="muted ai-hint">À l’heure de cet appareil ({zone}).</p>
        </div>
      )}

      <div className="ai-review-notes">
        <label>
          <span>Ce que le coach doit savoir</span>
        <textarea
          className="textarea"
          rows={3}
          maxLength={REVIEW_NOTES_MAX}
          value={form.notes}
          placeholder="Ex. : je cours le samedi à la place de la séance jambes, épaule droite fragile"
          onChange={(e) => set({ notes: e.target.value })}
        />
        </label>
        <p className="muted ai-hint">Tes objectifs, tes contraintes : lu à chaque analyse, celles que tu lances aussi.</p>
      </div>

      {failure && (
        <p className="garmin-problem" role="alert">
          {failure}
        </p>
      )}
      <div className="garmin-actions">
        <button type="submit" className="btn" disabled={busy || !reviewChanged(form, state.settings)}>
          {busy ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </div>

      {state.lastError && state.settings.mode !== 'off' && <p className="muted ai-review-error">{reviewErrorLine(state.lastError)}</p>}
    </form>
    </section>
  );
}
