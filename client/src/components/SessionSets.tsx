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
  const out: { name: string; values: string[]; weight: number | null }[] = [];
  for (const s of d.sets) {
    let g = out.find((x) => x.name === s.exerciseName);
    if (!g) {
      g = { name: s.exerciseName, values: [], weight: s.weight };
      out.push(g);
    }
    g.values.push(s.seconds !== null ? `${s.seconds} s` : String(s.reps ?? '–'));
  }
  return out;
}
