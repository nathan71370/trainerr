import { fmtWeight } from '../format';
import type { SessionDetail } from '../types';

/** The sets of a finished session, one row per exercise: « 12 · 10 · 8 @ 20 kg ». */
export function SessionSets({ detail }: { detail: SessionDetail }) {
  return (
    <table>
      <tbody>
        {groupSets(detail).map((g) => (
          <tr key={g.name}>
            <td>{g.name}</td>
            <td className="num">
              {g.values.join(' · ')}
              {g.weight ? ` @ ${fmtWeight(g.weight)}` : ''}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function groupSets(d: SessionDetail): { name: string; values: string[]; weight: number | null }[] {
  const groups: { name: string; sets: SessionDetail['sets'] }[] = [];
  for (const s of d.sets) {
    let g = groups.find((x) => x.name === s.exerciseName);
    if (!g) {
      g = { name: s.exerciseName, sets: [] };
      groups.push(g);
    }
    g.sets.push(s);
  }
  return groups.map((g) => {
    const value = (s: SessionDetail['sets'][number]) => (s.seconds !== null ? `${s.seconds} s` : String(s.reps ?? '–'));
    // one load for the whole exercise is written once at the end; different loads are written on each set
    const same = g.sets.every((s) => s.weight === g.sets[0].weight);
    return {
      name: g.name,
      values: g.sets.map((s) => (same || s.weight === null ? value(s) : `${value(s)} @ ${fmtWeight(s.weight)}`)),
      weight: same ? g.sets[0].weight : null,
    };
  });
}
