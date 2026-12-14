import { useEffect, useRef, useState } from 'react';
import { selectWorkout, useStore } from '../store';
import { fmtSpec, fmtWeight, plural } from '../format';
import { Confirm, Field, Top } from '../components/ui';
import type { ItemInput } from '../api';
import { WEEKDAYS_SHORT } from '../types';
import type { LibraryFilter } from '../library';
import { ExerciseFilter, LibraryResults, initialFilter } from '../components/ExerciseFilter';

export function Workouts() {
  const boot = useStore((s) => s.boot)!;
  const go = useStore((s) => s.go);
  const byId = new Map(boot.exercises.map((e) => [e.id, e]));
  return (
    <>
      <Top title="Séances">
        {boot.ai !== null && (
          <button className="btn btn-quiet btn-sm" onClick={() => go({ name: 'aiProgram' })}>
            Créer avec l’IA
          </button>
        )}
        <button className="btn" onClick={() => go({ name: 'workout', id: null })}>
          Nouvelle séance
        </button>
      </Top>
      <div className="cards">
        {boot.workouts.map((w) => {
          const days = boot.schedule.map((id, i) => (id === w.id ? WEEKDAYS_SHORT[i] : null)).filter(Boolean);
          const sets = w.items.reduce((n, it) => n + (byId.has(it.exerciseId) ? it.sets : 0), 0);
          return (
            <button key={w.id} className="card" onClick={() => go({ name: 'workout', id: w.id })}>
              <h3>{w.name}</h3>
              <span className="meta">
                {w.subtitle ? `${w.subtitle} · ` : ''}
                {plural(w.items.length, 'exercice')}, {plural(sets, 'série')}
              </span>
              <span className="meta">{days.length ? days.join(', ') : 'Pas programmée'}</span>
            </button>
          );
        })}
        <button className="card add" onClick={() => go({ name: 'workout', id: null })}>
          + Ajouter une séance
        </button>
      </div>
    </>
  );
}

type Draft = { name: string; subtitle: string; warmup: string; items: (ItemInput & { key: number })[] };

export function WorkoutEdit({ id }: { id: number | null }) {
  const boot = useStore((s) => s.boot)!;
  const workout = useStore((s) => selectWorkout(s, id));
  const { go, saveWorkout, deleteWorkout, notify } = useStore();
  const [draft, setDraft] = useState<Draft>(() => ({
    name: workout?.name ?? '',
    subtitle: workout?.subtitle ?? '',
    warmup: workout?.warmup ?? '',
    items: (workout?.items ?? []).map((it, i) => ({ key: i, exerciseId: it.exerciseId, sets: it.sets, targetMin: it.targetMin, targetMax: it.targetMax, weight: it.weight })),
  }));
  const [picking, setPicking] = useState(false);
  const profile = boot.settings.equipment;
  // the group and the switch stay between two picks of the same edit (several chest exercises in a row), the search is cleared
  const [filter, setFilter] = useState<LibraryFilter>(() => initialFilter(profile));
  const pickerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // bring the picker to the top of the screen: search and chips first, results under them
    if (picking) pickerRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [picking]);
  const [saving, setSaving] = useState(false);
  const byId = new Map(boot.exercises.map((e) => [e.id, e]));
  const inWorkout = new Set(draft.items.map((it) => it.exerciseId));

  const update = (key: number, patch: Partial<ItemInput>) => setDraft((d) => ({ ...d, items: d.items.map((it) => (it.key === key ? { ...it, ...patch } : it)) }));
  const move = (key: number, dir: -1 | 1) =>
    setDraft((d) => {
      const i = d.items.findIndex((it) => it.key === key);
      const j = i + dir;
      if (j < 0 || j >= d.items.length) return d;
      const items = [...d.items];
      [items[i], items[j]] = [items[j], items[i]];
      return { ...d, items };
    });
  const remove = (key: number) => setDraft((d) => ({ ...d, items: d.items.filter((it) => it.key !== key) }));
  const add = (exerciseId: number) => {
    const ex = byId.get(exerciseId)!;
    const isTime = ex.mode === 'time';
    setDraft((d) => ({
      ...d,
      items: [...d.items, { key: Date.now(), exerciseId, sets: 3, targetMin: isTime ? 30 : 8, targetMax: isTime ? 45 : 12, weight: null }],
    }));
    setPicking(false);
  };

  const save = async () => {
    if (!draft.name.trim()) {
      notify('Donne un nom à la séance.', true);
      return;
    }
    setSaving(true);
    try {
      await saveWorkout(id, {
        name: draft.name.trim(),
        subtitle: draft.subtitle.trim(),
        warmup: draft.warmup.trim(),
        items: draft.items.filter((it) => byId.has(it.exerciseId)).map(({ exerciseId, sets, targetMin, targetMax, weight }) => ({ exerciseId, sets, targetMin, targetMax, weight })),
      });
      notify('Séance enregistrée.');
      go({ name: 'workouts' });
    } catch (e) {
      notify(e instanceof Error ? e.message : 'erreur', true);
    } finally {
      setSaving(false);
    }
  };

  const numOrNull = (v: string) => (v.trim() === '' ? null : Math.max(0, Number(v)));

  return (
    <>
      <Top title={id === null ? 'Nouvelle séance' : workout?.name}>
        <button className="btn btn-quiet" onClick={() => go({ name: 'workouts' })}>
          Annuler
        </button>
        <button className="btn" disabled={saving} onClick={() => void save()}>
          Enregistrer
        </button>
      </Top>
      <div className="form">
        <div className="form-row">
          <Field label="Nom">
            <input className="field" type="text" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Séance C" />
          </Field>
          <Field label="Sous-titre (facultatif)">
            <input className="field" type="text" value={draft.subtitle} onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })} placeholder="Jambes" />
          </Field>
        </div>
        <Field label="Échauffement (facultatif, une étape par ligne)">
          <textarea className="textarea" value={draft.warmup} onChange={(e) => setDraft({ ...draft, warmup: e.target.value })} placeholder="Affiché avant la première série. Laisse vide pour démarrer directement." />
        </Field>

        <ul className="items">
          {draft.items.map((it, i) => {
            const ex = byId.get(it.exerciseId);
            if (!ex) return null;
            const isTime = ex.mode === 'time';
            const isMax = it.targetMin === null && it.targetMax === null;
            return (
              <li key={it.key} className="item">
                <span>
                  <span className="title">{ex.name}</span>
                  <br />
                  <span className="muted num small">
                    {fmtSpec({ ...it, id: 0, position: i }, ex.mode)}
                    {it.weight !== null ? ` · ${fmtWeight(it.weight)}` : ''}
                    {ex.unilateral ? ' · par côté' : ''}
                  </span>
                </span>
                <span className="row" style={{ gap: 6 }}>
                  <button className="iconbtn" aria-label="Monter" disabled={i === 0} onClick={() => move(it.key, -1)}>
                    ↑
                  </button>
                  <button className="iconbtn" aria-label="Descendre" disabled={i === draft.items.length - 1} onClick={() => move(it.key, 1)}>
                    ↓
                  </button>
                  <button className="iconbtn danger" aria-label="Retirer" onClick={() => remove(it.key)}>
                    ✕
                  </button>
                </span>
                <div className="controls">
                  <label>
                    <span>Séries</span>
                    <input className="field" type="number" inputMode="numeric" min={1} max={20} value={it.sets} onChange={(e) => update(it.key, { sets: Math.min(20, Math.max(1, Number(e.target.value) || 1)) })} />
                  </label>
                  {!isTime && (
                    <div className="seg">
                      <button type="button" aria-pressed={isMax} onClick={() => update(it.key, { targetMin: null, targetMax: null })}>
                        Au max
                      </button>
                      <button type="button" aria-pressed={!isMax} onClick={() => update(it.key, { targetMin: 8, targetMax: 12 })}>
                        Fourchette
                      </button>
                    </div>
                  )}
                  {!isMax && (
                    <>
                      <label>
                        <span>{isTime ? 'De (s)' : 'De'}</span>
                        <input className="field" type="number" inputMode="numeric" min={1} value={it.targetMin ?? ''} onChange={(e) => update(it.key, { targetMin: numOrNull(e.target.value) })} />
                      </label>
                      <label>
                        <span>{isTime ? 'à (s)' : 'à'}</span>
                        <input className="field" type="number" inputMode="numeric" min={1} value={it.targetMax ?? ''} onChange={(e) => update(it.key, { targetMax: numOrNull(e.target.value) })} />
                      </label>
                    </>
                  )}
                  {ex.weighted && (
                    <label>
                      <span>Charge (kg)</span>
                      <input className="field" type="number" inputMode="decimal" min={0} step={0.5} value={it.weight ?? ''} placeholder="—" onChange={(e) => update(it.key, { weight: numOrNull(e.target.value) })} />
                    </label>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        {picking ? (
          <div className="library picking" ref={pickerRef}>
            <div className="row between">
              <span className="muted">Choisis un exercice</span>
              <button className="btn btn-quiet btn-sm" onClick={() => setPicking(false)}>
                Fermer
              </button>
            </div>
            <ExerciseFilter filter={filter} onChange={setFilter} profile={profile} />
            <LibraryResults
              all={boot.exercises}
              filter={filter}
              onChange={setFilter}
              profile={profile}
              onPick={(ex) => {
                add(ex.id);
                setFilter((f) => ({ ...f, query: '' }));
              }}
              aside={(ex) => (inWorkout.has(ex.id) ? <small className="muted">Déjà dans la séance</small> : null)}
            />
            <button className="btn btn-quiet lib-new" onClick={() => go({ name: 'exercise', id: null })}>
              + Créer un nouvel exercice
            </button>
          </div>
        ) : (
          <button className="btn btn-quiet" onClick={() => setPicking(true)}>
            + Ajouter un exercice
          </button>
        )}

        {id !== null && (
          <div className="row" style={{ marginTop: 24, justifyContent: 'flex-end' }}>
            <Confirm
              label="Supprimer la séance"
              confirmLabel="Oui, supprimer"
              onConfirm={() => {
                void deleteWorkout(id).then(() => {
                  notify('Séance supprimée.');
                  go({ name: 'workouts' });
                });
              }}
            />
          </div>
        )}
      </div>
    </>
  );
}
