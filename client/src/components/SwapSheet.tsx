import { useEffect, useRef, useState } from 'react';
import { EQUIPMENT_LABELS, GROUP_LABELS, substitutes, type LibraryFilter } from '../library';
import type { EquipmentProfile, Exercise } from '../types';
import { ExerciseFilter, ExerciseThumb, LibraryResults } from './ExerciseFilter';

/**
 * "Remplacer" during a session: the machine is taken or the equipment is missing. Suggests exercises of the
 * same muscle group the member can do with their equipment; the whole library is one tap away. The choice
 * holds for this session only: the program is never changed.
 */
export function SwapSheet({
  current,
  planned,
  all,
  profile,
  inSession,
  onPick,
  onClose,
}: {
  /** the exercise on screen */
  current: Exercise;
  /** the exercise of the program when `current` already replaces it */
  planned: Exercise | null;
  all: Exercise[];
  profile: EquipmentProfile | null;
  /** exercises of this session: not suggested a second time */
  inSession: ReadonlySet<number>;
  onPick: (ex: Exercise) => void;
  onClose: () => void;
}) {
  // suggestions follow the muscle group of the program, even after a first replacement
  const reference = planned ?? current;
  const suggested = substitutes(all, reference, profile, inSession).filter((ex) => ex.id !== current.id);
  const [filter, setFilter] = useState<LibraryFilter | null>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const equipmentLine = (ex: Exercise) => {
    const tags = ex.equipment.filter((t) => t !== 'bodyweight');
    return <small className="muted">{tags.length > 0 ? tags.map((t) => EQUIPMENT_LABELS[t]).join(' · ') : ex.group ? 'Poids du corps' : 'Exercice perso'}</small>;
  };
  const others = all.filter((ex) => ex.id !== current.id && ex.id !== planned?.id);

  return (
    <div className="swap" ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`Remplacer ${current.name}`}>
      <div className="swap-head">
        <div>
          <p className="kicker">Remplacer</p>
          <h2>{current.name}</h2>
        </div>
        <button type="button" className="btn btn-quiet btn-sm" onClick={onClose}>
          Fermer
        </button>
      </div>
      <p className="swap-note">Pour cette séance seulement. Ton programme ne change pas.</p>

      {planned && (
        <button type="button" className="btn btn-quiet swap-back" onClick={() => onPick(planned)}>
          Revenir à {planned.name}
        </button>
      )}

      {filter === null ? (
        <>
          {suggested.length > 0 ? (
            <>
              <p className="count lib-count">
                {reference.group ? GROUP_LABELS[reference.group] : ''}
                {profile?.mode === 'home' ? ' · avec ton matériel' : ''}
              </p>
              <ul className="lib-list">
                {suggested.map((ex) => (
                  <li key={ex.id}>
                    <button type="button" className="lib-row" onClick={() => onPick(ex)}>
                      <ExerciseThumb exercise={ex} />
                      <span className="lib-text">
                        <b>{ex.name}</b>
                        {ex.muscles && <span className="muted">{ex.muscles}</span>}
                        {equipmentLine(ex)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="lib-empty">
              <p>{reference.group ? 'Aucun autre exercice de ce groupe avec ton matériel.' : 'Pas de suggestion pour un exercice perso.'}</p>
            </div>
          )}
          <button type="button" className="btn btn-quiet swap-all" onClick={() => setFilter({ query: '', group: reference.group, mineOnly: false, discipline: reference.discipline })}>
            Chercher dans tous les exercices
          </button>
        </>
      ) : (
        <>
          <ExerciseFilter filter={filter} onChange={setFilter} profile={profile} all={all} />
          <LibraryResults all={others} filter={filter} onChange={setFilter} profile={profile} onPick={onPick} aside={equipmentLine} />
        </>
      )}
    </div>
  );
}
