import { useEffect, useRef, useState } from 'react';
import { Select } from '@azrodorza/inkrr/react';
import { selectWorkout, useStore } from '../store';
import { fmtRest, fmtSpec, fmtSprings, fmtWeight, itemSprings, plural } from '../format';
import { allowsMax, MAX_MINUTES, newItem, noFailure, notePlaceholder, restChoices } from '../editor';
import { autoImplement, IMPLEMENT_LABELS } from '../plates';
import { IMPLEMENTS, MAX_SPRINGS, type Implement } from '../types';
import * as superset from '../superset';
import { Confirm, Field, Stepper, Top } from '../components/ui';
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

const MAX_NOTE = 200;

export function WorkoutEdit({ id }: { id: number | null }) {
  const boot = useStore((s) => s.boot)!;
  const workout = useStore((s) => selectWorkout(s, id));
  const { go, saveWorkout, deleteWorkout, notify } = useStore();
  const [draft, setDraft] = useState<Draft>(() => ({
    name: workout?.name ?? '',
    subtitle: workout?.subtitle ?? '',
    warmup: workout?.warmup ?? '',
    items: (workout?.items ?? []).map((it, i) => {
      // off strength an item is never « to the max »: one stored that way opens on the flow range
      const ex = boot.exercises.find((e) => e.id === it.exerciseId);
      const target = ex ? noFailure({ targetMin: it.targetMin, targetMax: it.targetMax }, ex) : it;
      return {
        key: i, exerciseId: it.exerciseId, sets: it.sets, targetMin: target.targetMin, targetMax: target.targetMax, weight: it.weight,
        restSeconds: it.restSeconds ?? null, note: it.note ?? '', implement: it.implement ?? null, superset: it.superset === true,
        springs: it.springs ?? null,
      };
    }),
  }));
  // the items whose rest, note and implement are unfolded
  const [more, setMore] = useState<Set<number>>(() => new Set());
  const toggleMore = (key: number) =>
    setMore((open) => {
      const next = new Set(open);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const [picking, setPicking] = useState(false);
  const profile = boot.settings.equipment;
  // the group and the switch stay between two picks of the same edit (several chest exercises in a row), the search is cleared
  const [filter, setFilter] = useState<LibraryFilter>(() => initialFilter(profile, boot.exercises));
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
      // a superset follows its two exercises; it is undone when one of them leaves it (see superset.ts)
      return { ...d, items: superset.move(d.items, d.items.findIndex((it) => it.key === key), dir) };
    });
  const remove = (key: number) => setDraft((d) => ({ ...d, items: superset.remove(d.items, d.items.findIndex((it) => it.key === key)) }));
  const setLinked = (key: number, linked: boolean) =>
    setDraft((d) => {
      const i = d.items.findIndex((it) => it.key === key);
      return { ...d, items: linked ? superset.link(d.items, i) : superset.unlink(d.items, i) };
    });
  const add = (exerciseId: number) => {
    const ex = byId.get(exerciseId)!;
    setDraft((d) => ({
      ...d,
      items: [...d.items, { key: Date.now(), exerciseId, ...newItem(ex), note: '', implement: null, superset: false }],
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
        items: draft.items
          .filter((it) => byId.has(it.exerciseId))
          .map(({ exerciseId, sets, targetMin, targetMax, weight, restSeconds, note, implement, superset: linked, springs }) => ({ exerciseId, sets, ...noFailure({ targetMin, targetMax }, byId.get(exerciseId)!), weight, restSeconds: restSeconds ?? null, note: (note ?? '').trim(), implement: implement ?? null, superset: linked === true, springs: springs ?? null })),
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
  const places = superset.places(draft.items);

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
            // the bike: one duration in minutes, kept in seconds (min = max)
            const inMinutes = ex.discipline === 'cardio';
            const onSprings = ex.load === 'springs';
            const springs = itemSprings(it, ex) ?? 0;
            // « Au max » is to failure: strength only, off strength an item always counts a range
            const canMax = allowsMax(ex);
            const isMax = canMax && it.targetMin === null && it.targetMax === null;
            const rest = it.restSeconds ?? null;
            const note = it.note ?? '';
            const open = more.has(it.key);
            const restOptions = [
              { value: '', label: `Général (${fmtRest(boot.settings.restSeconds)})` },
              ...restChoices(ex, rest).map((s) => ({ value: String(s), label: s === 0 ? 'Enchaîner' : fmtRest(s) })),
            ];
            const implementOptions = [
              { value: '', label: `Automatique (${IMPLEMENT_LABELS[autoImplement(ex.equipment)].toLowerCase()})` },
              ...IMPLEMENTS.map((v) => ({ value: v, label: IMPLEMENT_LABELS[v] })),
            ];
            return (
              <li key={it.key} className={`item${places[i] === 'alone' ? '' : ` ss-${places[i]}`}`}>
                <span>
                  {places[i] !== 'alone' && <span className="ss-label">Superset</span>}
                  <span className="title">{ex.name}</span>
                  <br />
                  <span className="muted num small">
                    {fmtSpec({ ...it, id: 0, position: i }, ex.mode, inMinutes)}
                    {it.weight !== null ? ` · ${fmtWeight(it.weight)}` : ''}
                    {onSprings ? ` · ${fmtSprings(springs)}` : ''}
                    {ex.unilateral ? ' · par côté' : ''}
                    {rest === 0 ? ' · enchaîné' : rest !== null ? ` · repos ${fmtRest(rest)}` : ''}
                  </span>
                  {note.trim() && !open && <span className="item-note">{note.trim()}</span>}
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
                  {!isTime && canMax && (
                    <div className="seg">
                      <button type="button" aria-pressed={isMax} onClick={() => update(it.key, { targetMin: null, targetMax: null })}>
                        Au max
                      </button>
                      <button type="button" aria-pressed={!isMax} onClick={() => update(it.key, { targetMin: 8, targetMax: 12 })}>
                        Fourchette
                      </button>
                    </div>
                  )}
                  {inMinutes ? (
                    <label>
                      <span>Durée (min)</span>
                      <input
                        className="field"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={MAX_MINUTES}
                        value={it.targetMax === null ? '' : Math.max(1, Math.round(it.targetMax / 60))}
                        onChange={(e) => {
                          const min = numOrNull(e.target.value);
                          const seconds = min === null ? null : Math.min(MAX_MINUTES, Math.max(1, Math.round(min))) * 60;
                          update(it.key, { targetMin: seconds, targetMax: seconds });
                        }}
                      />
                    </label>
                  ) : !isMax && (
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
                  {onSprings && <Stepper label="Ressorts" value={springs} min={0} max={MAX_SPRINGS} step={1} onChange={(v) => update(it.key, { springs: v })} />}
                  {ex.weighted && (
                    <label>
                      <span>Charge (kg)</span>
                      <input className="field" type="number" inputMode="decimal" min={0} step={0.5} value={it.weight ?? ''} placeholder="—" onChange={(e) => update(it.key, { weight: numOrNull(e.target.value) })} />
                    </label>
                  )}
                  <button type="button" className="linkish item-more-toggle" aria-expanded={open} onClick={() => toggleMore(it.key)}>
                    {open ? 'Replier' : ex.weighted ? 'Repos, consigne, matériel' : 'Repos, consigne'}
                  </button>
                </div>
                {open && (
                  <div className="item-more">
                    <div className="item-more-row">
                      <span>Repos</span>
                      <Select aria-label={`Repos après chaque série, ${ex.name}`} value={rest === null ? '' : String(rest)} onChange={(v) => update(it.key, { restSeconds: v === '' ? null : Number(v) })} options={restOptions} />
                    </div>
                    {ex.weighted && (
                      <div className="item-more-row">
                        <span>Matériel</span>
                        <Select aria-label={`Matériel chargé, ${ex.name}`} value={it.implement ?? ''} onChange={(v) => update(it.key, { implement: v === '' ? null : (v as Implement) })} options={implementOptions} />
                      </div>
                    )}
                    <label className="item-more-row">
                      <span>Consigne</span>
                      <input className="field" type="text" maxLength={MAX_NOTE} value={note} placeholder={notePlaceholder(ex)} onChange={(e) => update(it.key, { note: e.target.value })} />
                    </label>
                  </div>
                )}
                {places[i] === 'first' && (
                  <div className="item-link">
                    <span>Enchaîné avec {byId.get(draft.items[i + 1].exerciseId)?.name ?? 'le suivant'}, sans repos. Le repos vient après les deux.</span>
                    <button type="button" className="linkish" onClick={() => setLinked(it.key, false)}>
                      Délier
                    </button>
                  </div>
                )}
                {superset.canLink(draft.items, i) && (
                  <div className="item-link">
                    <button type="button" className="linkish" aria-label={`Lier ${ex.name} à l’exercice suivant en superset`} onClick={() => setLinked(it.key, true)}>
                      Lier au suivant en superset
                    </button>
                  </div>
                )}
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
            <ExerciseFilter filter={filter} onChange={setFilter} profile={profile} all={boot.exercises} />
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
