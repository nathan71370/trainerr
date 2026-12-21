import { useState, type FormEvent } from 'react';
import { useStore } from '../store';
import { formOf, gearOf, MAX_PLATE_LINES, type GearForm } from '../gear';

const BARS: { key: 'barbell' | 'ezBar' | 'dumbbell'; label: string }[] = [
  { key: 'barbell', label: 'Barre droite' },
  { key: 'ezBar', label: 'Barre EZ' },
  { key: 'dumbbell', label: 'Une poignée d’haltère, avec ses stop-disques' },
];

/**
 * Settings, « Barres et disques »: the weight of each bar and the discs owned, declared once.
 * With them the break before a new exercise tells which discs to put on each side.
 */
export function GearEditor() {
  const saved = useStore((s) => s.boot!.settings.gear);
  const { setGear, notify } = useStore();
  const [form, setForm] = useState<GearForm>(() => formOf(saved));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const changed = JSON.stringify(form) !== JSON.stringify(formOf(saved));

  const setPlate = (i: number, patch: Partial<GearForm['plates'][number]>) => setForm((f) => ({ ...f, plates: f.plates.map((p, j) => (j === i ? { ...p, ...patch } : p)) }));

  const onSave = async (e: FormEvent) => {
    e.preventDefault();
    const gear = gearOf(form);
    if (typeof gear === 'string') {
      setProblem(gear);
      return;
    }
    setProblem(null);
    setBusy(true);
    try {
      await setGear(gear);
      // as stored: sorted, equal weights added up
      setForm(formOf(useStore.getState().boot?.settings.gear ?? gear));
      notify('Barres et disques enregistrés.');
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'erreur');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="gear" onSubmit={(e) => void onSave(e)}>
      <h4>Barres et disques</h4>
      <p className="muted gear-intro">Le poids de tes barres à vide et tous tes disques. Pendant le repos, tu sauras lesquels mettre de chaque côté. Laisse vide ce que tu n’as pas.</p>
      <div className="gear-bars">
        {BARS.map((b) => (
          <label key={b.key} className="gear-bar">
            <span>{b.label}</span>
            <span className="gear-kg">
              <input className="field num" type="text" inputMode="decimal" maxLength={6} placeholder="—" value={form[b.key]} onChange={(e) => setForm({ ...form, [b.key]: e.target.value })} />
              <small>kg</small>
            </span>
          </label>
        ))}
      </div>
      <p className="gear-sub">Disques</p>
      {form.plates.length > 0 && (
        <ul className="gear-plates">
          {form.plates.map((p, i) => (
            <li key={i}>
              <span className="gear-kg">
                <input className="field num" type="text" inputMode="decimal" maxLength={6} placeholder="5" aria-label={`Disque ${i + 1} : poids en kg`} value={p.kg} onChange={(e) => setPlate(i, { kg: e.target.value })} />
                <small>kg</small>
              </span>
              <span className="gear-times" aria-hidden="true">
                ×
              </span>
              <span className="gear-kg">
                <input className="field num" type="text" inputMode="numeric" maxLength={2} placeholder="2" aria-label={`Disque ${i + 1} : combien tu en as`} value={p.count} onChange={(e) => setPlate(i, { count: e.target.value })} />
                <small>disques</small>
              </span>
              <button type="button" className="iconbtn danger" aria-label={`Retirer le disque ${i + 1}`} onClick={() => setForm({ ...form, plates: form.plates.filter((_, j) => j !== i) })}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      {form.plates.length < MAX_PLATE_LINES && (
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => setForm({ ...form, plates: [...form.plates, { kg: '', count: '' }] })}>
          + Ajouter un disque
        </button>
      )}
      <p className="muted hint">Compte tous les disques d’un même poids. Il en faut deux pour une barre ou un haltère, quatre pour une paire d’haltères.</p>
      {problem && <p className="garmin-problem">{problem}</p>}
      <div className="garmin-actions">
        <button type="submit" className="btn" disabled={busy || !changed}>
          {busy ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </div>
    </form>
  );
}
