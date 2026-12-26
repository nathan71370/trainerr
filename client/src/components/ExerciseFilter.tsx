import { useEffect, useRef, type ReactNode } from 'react';
import { DISCIPLINE_KEY, DISCIPLINE_LABELS, GROUP_LABELS, disciplinesFor, filterExercises, groupsOf, startDiscipline, type LibraryFilter } from '../library';
import { plural } from '../format';
import type { Discipline, EquipmentProfile, Exercise, MuscleGroup } from '../types';
import { ExerciseAnim } from '../anim/ExerciseAnim';
import { ANIMS } from '../anim/catalog';
import { Toggle } from './ui';

const storedDiscipline = () => {
  try {
    return localStorage.getItem(DISCIPLINE_KEY);
  } catch {
    return null;
  }
};

/**
 * "Mon matériel" is on by default once the member has said what they have (shown at home, and at the gym outside strength).
 * The discipline is the one last chosen on this device while the member can still do it, strength otherwise.
 */
export const initialFilter = (profile: EquipmentProfile | null, all: Exercise[]): LibraryFilter => ({
  query: '',
  group: null,
  mineOnly: profile !== null,
  discipline: startDiscipline(storedDiscipline(), disciplinesFor(all, profile)),
});

/**
 * Search, the disciplines the member can do (only once a new machine opens a second one), the muscle groups of
 * that discipline as one row of chips that scrolls sideways, and the "my equipment" switch.
 * Shared by the Exercises screen, the picker of the workout editor and the swap sheet; the state lives in the screen.
 */
export function ExerciseFilter({ filter, onChange, profile, all }: { filter: LibraryFilter; onChange: (f: LibraryFilter) => void; profile: EquipmentProfile | null; all: Exercise[] }) {
  const row = useRef<HTMLDivElement>(null);
  // at the gym everything is there for strength; the switch matters there only for the reformer's box or the bike
  const showMine = profile !== null && (profile.mode === 'home' || filter.discipline !== 'strength');
  const disciplines = disciplinesFor(all, profile);
  const groups = groupsOf(all, filter.discipline, profile, filter.mineOnly);

  // a machine unticked meanwhile: back to strength rather than a list of what can no longer be done
  const lost = !disciplines.includes(filter.discipline);
  useEffect(() => {
    if (lost) onChange({ ...filter, discipline: 'strength', group: null });
    // only when it becomes lost: the filter of that render is the one to correct
  }, [lost]);

  const pickDiscipline = (discipline: Discipline) => {
    try {
      localStorage.setItem(DISCIPLINE_KEY, discipline);
    } catch {
      // private browsing: chosen for this visit only
    }
    onChange({ ...filter, discipline, group: null });
  };

  // keep the selected chip in sight (it may sit past the right edge of a phone)
  useEffect(() => {
    const el = row.current;
    const chip = el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!el || !chip) return;
    const left = chip.offsetLeft - (el.clientWidth - chip.offsetWidth) / 2;
    if (typeof el.scrollTo === 'function') el.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
  }, [filter.group, filter.discipline]);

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
        {showMine && <Toggle label="Mon matériel" value={filter.mineOnly} onChange={(mineOnly) => onChange({ ...filter, mineOnly, group: filter.group !== null && !groupsOf(all, filter.discipline, profile, mineOnly).includes(filter.group) ? null : filter.group })} />}
      </div>
      {disciplines.length > 1 && (
        <div className="chips lib-groups lib-disciplines" role="group" aria-label="Disciplines">
          {disciplines.map((d) => (
            <button key={d} type="button" className="chip" aria-pressed={filter.discipline === d} onClick={() => filter.discipline !== d && pickDiscipline(d)}>
              {DISCIPLINE_LABELS[d]}
            </button>
          ))}
        </div>
      )}
      <div className="chips lib-groups" ref={row} role="group" aria-label="Groupes musculaires">
        {chip(null, 'Tous')}
        {groups.map((g) => chip(g, GROUP_LABELS[g]))}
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
