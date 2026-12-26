import { Fragment } from 'react';
import { fmtMinutes, fmtSprings, fmtWeight } from '../format';
import type { SessionDetail } from '../types';

/** The sets of a finished session, one row per exercise: « 12 · 10 · 8 @ 20 kg », « 8 · 8 · 3 ressorts », « 20 min ». */
export function SessionSets({ detail }: { detail: Pick<SessionDetail, 'sets'> }) {
  return (
    <table>
      <tbody>
        {groupSets(detail).map((g) => (
          <tr key={g.name}>
            <td>{g.name}</td>
            <td className="num">{g.line.includes(', ') ? <WholeSets line={g.line} /> : g.line}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Sets written in full (different springs) never break inside one set, only after a comma. */
function WholeSets({ line }: { line: string }) {
  return line.split(', ').map((part, i) => (
    <Fragment key={i}>
      {i > 0 && ', '}
      <span style={{ whiteSpace: 'nowrap' }}>{part}</span>
    </Fragment>
  ));
}

type DoneSet = SessionDetail['sets'][number];

export function groupSets(d: Pick<SessionDetail, 'sets'>): { name: string; line: string }[] {
  const groups: { name: string; sets: DoneSet[] }[] = [];
  for (const s of d.sets) {
    let g = groups.find((x) => x.name === s.exerciseName);
    if (!g) {
      g = { name: s.exerciseName, sets: [] };
      groups.push(g);
    }
    g.sets.push(s);
  }
  return groups.map((g) => {
    // the bike in minutes, any other timed set in seconds
    const value = (s: DoneSet) => (s.seconds !== null ? (s.discipline === 'cardio' ? fmtMinutes(s.seconds) : `${s.seconds} s`) : String(s.reps ?? '–'));
    // springs, like a load: once at the end when equal, else each set in full (« 8 · 3 ressorts, 10 · 2 ressorts »)
    if (g.sets.some((s) => s.springs !== null)) {
      const same = g.sets.every((s) => s.springs === g.sets[0].springs);
      const springsOf = (s: DoneSet) => (s.springs === null ? '' : ` · ${fmtSprings(s.springs)}`);
      return { name: g.name, line: same ? `${g.sets.map(value).join(' · ')}${springsOf(g.sets[0])}` : g.sets.map((s) => `${value(s)}${springsOf(s)}`).join(', ') };
    }
    // one load for the whole exercise is written once at the end; different loads are written on each set
    const same = g.sets.every((s) => s.weight === g.sets[0].weight);
    const values = g.sets.map((s) => (same || s.weight === null ? value(s) : `${value(s)} @ ${fmtWeight(s.weight)}`));
    const weight = same ? g.sets[0].weight : null;
    return { name: g.name, line: `${values.join(' · ')}${weight ? ` @ ${fmtWeight(weight)}` : ''}` };
  });
}
