import { useEffect, useState, type FormEvent } from 'react';
import { api, localDate } from '../api';
import { useStore } from '../store';
import { bodyKgText, parseBodyKg } from '../bodyWeight';
import { GOOGLE_HEALTH_SOURCE } from '../googleHealth';
import { fmtDay } from '../stats';
import { Confirm } from './ui';
import type { BodyWeight } from '../types';

/** Entries listed under « Dernières pesées ». */
const RECENT = 6;

/** « aujourd’hui », « hier », « le 8 déc. », with the year when it is not this one. */
function fmtWhen(date: string, today: string): string {
  if (date === today) return 'aujourd’hui';
  const days = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${date}T12:00:00Z`)) / 86_400_000);
  if (days === 1) return 'hier';
  return `le ${fmtDay(date)}${date.slice(0, 4) === today.slice(0, 4) ? '' : ` ${date.slice(0, 4)}`}`;
}

/**
 * « Poids du corps », in the member's own space: the latest value, a field to note today's, and the last
 * entries to correct or delete. Private: nobody else sees it.
 */
export function BodyWeightBlock() {
  const latest = useStore((s) => s.boot!.bodyWeight);
  /** the weight arrives by itself from Google Health */
  const linked = useStore((s) => s.boot!.googleHealth?.connected === true);
  const { refreshBoot, notify } = useStore();
  const today = localDate();
  const [entries, setEntries] = useState<BodyWeight[] | null>(null);
  /** the day being noted or corrected, with what is typed */
  const [form, setForm] = useState<{ date: string; text: string } | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const reload = async () => {
    setEntries(await api.bodyWeights());
    // the latest value shown everywhere else (and the stats) follows
    await refreshBoot();
  };
  useEffect(() => {
    let alive = true;
    api.bodyWeights().then((list) => alive && setEntries(list)).catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const open = (date: string, kg: number | undefined) => {
    setProblem(null);
    setForm({ date, text: kg === undefined ? '' : bodyKgText(kg) });
  };

  const onSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const kg = parseBodyKg(form.text);
    if (kg === null) {
      setProblem('Un poids entre 20 et 400 kg, par exemple 72,4.');
      return;
    }
    setBusy(true);
    try {
      await api.setBodyWeight(form.date, kg);
      await reload();
      setForm(null);
      notify('Poids noté.');
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'erreur');
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async (date: string) => {
    try {
      await api.deleteBodyWeight(date);
      await reload();
      if (form?.date === date) setForm(null);
      notify('Pesée supprimée.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'erreur', true);
    }
  };

  const recent = (entries ?? []).slice(-RECENT).reverse();
  const todays = entries?.find((w) => w.date === today);

  return (
    <section className="surface-block bw">
      <div className="bw-head">
        <div>
          <h3>Poids du corps</h3>
          {latest ? (
            <p className="bw-value num">
              <b>{bodyKgText(latest.kg)}</b> kg <span className="muted">{fmtWhen(latest.date, today)}</span>
            </p>
          ) : (
            <p className="muted">{linked ? 'Pas encore de pesée. Ton poids arrive tout seul depuis Google Health.' : 'Pas encore noté. Toi seul le vois.'}</p>
          )}
        </div>
        {!form && (
          <button type="button" className="btn btn-sm" onClick={() => open(today, todays?.kg ?? latest?.kg)}>
            {todays ? 'Corriger aujourd’hui' : 'Noter aujourd’hui'}
          </button>
        )}
      </div>

      {form && (
        <form className="bw-form" onSubmit={(e) => void onSave(e)}>
          <label>
            <span>Ton poids {fmtWhen(form.date, today)}</span>
            <span className="gear-kg">
              <input className="field num" type="text" inputMode="decimal" maxLength={6} autoFocus value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} />
              <small>kg</small>
            </span>
          </label>
          {problem && <p className="garmin-problem">{problem}</p>}
          <div className="bw-actions">
            <button type="submit" className="btn btn-sm" disabled={busy}>
              {busy ? 'Enregistrement…' : 'Enregistrer'}
            </button>
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => setForm(null)}>
              Annuler
            </button>
          </div>
        </form>
      )}

      {recent.length > 0 && (
        <>
          <button type="button" className="linkish bw-toggle" aria-expanded={listOpen} onClick={() => setListOpen(!listOpen)}>
            {listOpen ? 'Masquer les pesées' : 'Dernières pesées'}
          </button>
          {listOpen && (
            <ul className="bw-list">
              {recent.map((w) => (
                <li key={w.date}>
                  <span className="num">
                    <b>{bodyKgText(w.kg)} kg</b> <span className="muted">{fmtWhen(w.date, today)}</span>
                    {w.source === GOOGLE_HEALTH_SOURCE ? <span className="bw-source">Google Health</span> : w.source !== 'manual' && <span className="bw-source">Import</span>}
                  </span>
                  <span className="bw-row-actions">
                    <button type="button" className="linkish" onClick={() => open(w.date, w.kg)}>
                      Corriger
                    </button>
                    <Confirm label="Supprimer" confirmLabel="Oui, supprimer" className="linkish danger" onConfirm={() => void onDelete(w.date)} />
                  </span>
                </li>
              ))}
            </ul>
          )}
          {listOpen && (
            <p className="muted hint">
              {linked ? 'Ton poids arrive tout seul depuis Google Health ; un poids que tu notes toi-même passe devant. ' : ''}Toi seul vois ton poids. La courbe est dans les Stats.
            </p>
          )}
        </>
      )}
    </section>
  );
}
