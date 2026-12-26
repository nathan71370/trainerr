import { useState } from 'react';
import { useStore } from '../store';
import { fmtRest, fmtSpec, fmtSprings, itemSprings, plural } from '../format';
import { ofName } from '../account';
import { programDays } from '../members';
import type { MemberProgram } from '../types';
import { places, ssClass } from '../superset';

/**
 * Another member's programme, read-only: one row per workout with its number of exercises.
 * `detailed` (member page): also the exercises of each workout and the days it is planned on.
 * `sets` (with `detailed`, programme preview): each exercise on its own line with its sets and range, « 3 × 8–12 ».
 */
export function ProgramView({ program, detailed = false, sets = false }: { program: MemberProgram; detailed?: boolean; sets?: boolean }) {
  const names = new Map(program.exercises.map((e) => [e.id, e.name]));
  const byId = new Map(program.exercises.map((e) => [e.id, e]));
  return (
    <ul className={`exlist${detailed ? ' program' : ''}`}>
      {program.workouts.map((w) => {
        const days = detailed ? programDays(program.schedule, w.id) : '';
        const exercises = detailed ? w.items.map((it) => names.get(it.exerciseId)).filter(Boolean) : [];
        return (
          <li key={w.id}>
            <span className="name">
              {w.name}
              {w.subtitle && <span className="muted"> · {w.subtitle}</span>}
              {detailed && !sets && exercises.length > 0 && <span className="program-exercises muted">{exercises.join(' · ')}</span>}
              {detailed && sets && (
                <ul className="program-sets">
                  {w.items.map((it, i) => {
                    const e = byId.get(it.exerciseId);
                    const place = places(w.items)[i];
                    return e ? (
                      <li key={it.id} className={ssClass(place)}>
                        <span>
                          {place === 'first' && <span className="ss-label">Superset</span>}
                          {e.name}
                        </span>
                        {e.discipline === 'strength' ? (
                          <span className="num">{fmtSpec(it, e.mode)}</span>
                        ) : (
                          // off strength: springs and the rest (part of the flow of the class) follow, each piece wrapping as a whole on a phone
                          <span className="num program-flow">
                            <span>{fmtSpec(it, e.mode, e.discipline === 'cardio')}</span>
                            {e.load === 'springs' && <> <span>· {fmtSprings(itemSprings(it, e)!)}</span></>}
                            {typeof it.restSeconds === 'number' && <> <span>· {it.restSeconds === 0 ? 'enchaîné' : `repos ${fmtRest(it.restSeconds)}`}</span></>}
                          </span>
                        )}
                      </li>
                    ) : null;
                  })}
                </ul>
              )}
            </span>
            <span className="spec num">
              {plural(w.items.length, 'exercice')}
              {days && <span className="program-days">{days}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Copies a member's programme into one's own (workouts added after one's own, empty days filled, no weights),
 * then reloads everything. Shared by the first screen and the member page.
 */
/** `copy` resolves to true when the programme was copied (false: the error was shown); it never rejects. */
export function useCopyProgram(): { busy: boolean; copy: (member: { id: number; name: string }) => Promise<boolean> } {
  const { copyProgram, notify } = useStore();
  const [busy, setBusy] = useState(false);
  const copy = async (member: { id: number; name: string }) => {
    setBusy(true);
    try {
      await copyProgram(member.id);
      notify(`Programme ${ofName(member.name)}${member.name} copié.`);
      return true;
    } catch (e) {
      notify(e instanceof Error ? e.message : 'erreur', true);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, copy };
}
