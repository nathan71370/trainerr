import { useEffect, useRef, type ReactNode } from 'react';
import { GROUP_LABELS, filterExercises, type LibraryFilter } from '../library';
import { plural } from '../format';
import { MUSCLE_GROUPS, type EquipmentProfile, type Exercise, type MuscleGroup } from '../types';
import { ExerciseAnim } from '../anim/ExerciseAnim';
import { ANIMS } from '../anim/catalog';
import { Toggle } from './ui';

/** "Mon matériel" is on by default once the member has said what they have (and means something at home only). */
export const initialFilter = (profile: EquipmentProfile | null): LibraryFilter => ({ query: '', group: null, mineOnly: profile !== null, discipline: 'strength' });

/**
 * Search, the muscle groups as one row of chips that scrolls sideways, and the "my equipment" switch.
 * Shared by the Exercises screen and the picker of the workout editor; the state lives in the screen.
 */
export function ExerciseFilter({ filter, onChange, profile }: { filter: LibraryFilter; onChange: (f: LibraryFilter) => void; profile: EquipmentProfile | null }) {
  const row = useRef<HTMLDivElement>(null);
  const showMine = profile !== null && profile.mode === 'home';

  // keep the selected chip in sight (it may sit past the right edge of a phone)
  useEffect(() => {
    const el = row.current;
    const chip = el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!el || !chip) return;
    const left = chip.offsetLeft - (el.clientWidth - chip.offsetWidth) / 2;
    if (typeof el.scrollTo === 'function') el.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
  }, [filter.group]);

  const chip = (group: MuscleGroup | null, label: string) => (
    <button key={group ?? 'all'} type="button" className="chip" aria-pressed={filter.group === group} onClick={() => onChange({ ...filter, group })}>
      {label}
    </button>
  );

  return (
    <div className="lib-filter">
      <div className="lib-search">
        <span className="lib-query">
          <input
            className="search"
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="Chercher"
            aria-label="Chercher un exercice"
            value={filter.query}
            onChange={(e) => onChange({ ...filter, query: e.target.value })}
          />
          {filter.query && (
            <button type="button" className="lib-clear" aria-label="Effacer la recherche" onClick={() => onChange({ ...filter, query: '' })}>
              ✕
            </button>
          )}
        </span>
        {showMine && <Toggle label="Mon matériel" value={filter.mineOnly} onChange={(mineOnly) => onChange({ ...filter, mineOnly })} />}
      </div>
      <div className="chips lib-groups" ref={row} role="group" aria-label="Groupes musculaires">
        {chip(null, 'Tous')}
        {MUSCLE_GROUPS.map((g) => chip(g, GROUP_LABELS[g]))}
      </div>
    </div>
  );
}

/** Figure, photo, or the plain tile: the same neutral box with the group label in small capitals. */
export function ExerciseThumb({ exercise }: { exercise: Exercise }) {
  if (exercise.media) return <img className="lib-thumb" src={exercise.media} alt="" loading="lazy" />;
  if (exercise.anim && ANIMS[exercise.anim])
    return (
      <span className="lib-thumb">
        <ExerciseAnim slug={exercise.anim} title={exercise.name} />
      </span>
    );
  return (
    <span className="lib-thumb plain" aria-hidden="true">
      {exercise.group ? GROUP_LABELS[exercise.group] : 'Perso'}
    </span>
  );
}

/** "Mes exercices" first, then the catalogue under one heading per group (the list comes sorted from filterExercises). */
export function LibraryList({ list, onPick, aside }: { list: Exercise[]; onPick: (ex: Exercise) => void; aside?: (ex: Exercise) => ReactNode }) {
  const sections: { key: string; title: string; items: Exercise[] }[] = [];
  for (const ex of list) {
    const key = ex.group ?? 'mine';
    const last = sections[sections.length - 1];
    if (last && last.key === key) last.items.push(ex);
    else sections.push({ key, title: ex.group ? GROUP_LABELS[ex.group] : 'Mes exercices', items: [ex] });
  }
  return (
    <>
      {sections.map((s) => (
        <section key={s.key} className="lib-section">
          <h2 className="lib-heading">{s.title}</h2>
          <ul className="lib-list">
            {s.items.map((ex) => (
              <li key={ex.id}>
                <button type="button" className="lib-row" onClick={() => onPick(ex)}>
                  <ExerciseThumb exercise={ex} />
                  <span className="lib-text">
                    <b>{ex.name}</b>
                    {ex.muscles && <span className="muted">{ex.muscles}</span>}
                    {aside?.(ex)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

/**
 * The filtered list with its count line. Never silently empty: when "Mon matériel" hides exercises, the count says
 * how many, and an empty result offers to show them.
 */
export function LibraryResults({
  all,
  filter,
  onChange,
  profile,
  onPick,
  aside,
}: {
  all: Exercise[];
  filter: LibraryFilter;
  onChange: (f: LibraryFilter) => void;
  profile: EquipmentProfile | null;
  onPick: (ex: Exercise) => void;
  aside?: (ex: Exercise) => ReactNode;
}) {
  const list = filterExercises(all, filter, profile);
  const hidden = filter.mineOnly ? filterExercises(all, { ...filter, mineOnly: false }, profile).length - list.length : 0;
  const showAll = () => onChange({ ...filter, mineOnly: false });

  if (list.length === 0)
    return (
      <div className="lib-empty">
        <p>Aucun exercice ne correspond.</p>
        {hidden > 0 && (
          <button type="button" className="btn btn-quiet" onClick={showAll}>
            Voir aussi hors de mon matériel ({hidden})
          </button>
        )}
      </div>
    );
  return (
    <>
      <p className="count lib-count num">
        {plural(list.length, 'exercice')}
        {hidden > 0 && (
          <>
            {' · '}
            <button type="button" className="link" onClick={showAll}>
              {hidden} hors de ton matériel
            </button>
          </>
        )}
      </p>
      <LibraryList list={list} onPick={onPick} aside={aside} />
    </>
  );
}
