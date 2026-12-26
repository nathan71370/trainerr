/**
 * Body trends and the comparison of muscle mass with training. Private: only the member's own figures, computed from
 * their weights and scale measures. Nothing of the `raw` column (nor birthday, height, gender, mac) is ever read here.
 */
import type { DatabaseSync } from 'node:sqlite';
import type { MuscleGroup } from './catalog/types.ts';
import { dayMeasures, type BodyMeasure } from './bodyMeasures.ts';
import { listBodyWeights } from './bodyWeight.ts';
import { addDays, round, weekBounds } from './weekly.ts';

export type Metric = 'weight' | 'fat' | 'muscle' | 'water' | 'visceral';
export type Zone = 'arms' | 'trunk' | 'legs';

/** Muscle groups of the catalogue that train each zone (`full-body` counts in the three). */
export const ZONE_GROUPS: Record<Zone, MuscleGroup[]> = {
  arms: ['biceps', 'triceps', 'forearms', 'shoulders'],
  trunk: ['chest', 'back', 'core'],
  legs: ['quadriceps', 'hamstrings', 'glutes', 'calves'],
};

const METRICS: Metric[] = ['weight', 'fat', 'muscle', 'water', 'visceral'];
const ZONES: Zone[] = ['arms', 'trunk', 'legs'];

/** Days a trend looks at (the day itself and the 6 before), values it needs, days a change needs between its ends. */
const TREND_DAYS = 7;
const TREND_MIN_VALUES = 3;
const CHANGE_MIN_DAYS = 14;

export interface DayValue {
  date: string;
  value: number;
}

/** mean of the day values of the 7 days ending on `date`, null under 3 values */
export function trendAt(values: DayValue[], date: string): number | null {
  const first = addDays(date, 1 - TREND_DAYS);
  const inside = values.filter((v) => v.date >= first && v.date <= date);
  if (inside.length < TREND_MIN_VALUES) return null;
  return round(inside.reduce((sum, v) => sum + v.value, 0) / inside.length, 2);
}

/** one point per day of [from, to] that has a trend */
export function trendLine(values: DayValue[], from: string, to: string): DayValue[] {
  const line: DayValue[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const value = trendAt(values, date);
    if (value !== null) line.push({ date, value });
  }
  return line;
}

/** last trend minus first trend, null when those two days are under 14 days apart */
export function changeOf(line: DayValue[]): number | null {
  if (line.length < 2) return null;
  const a = line[0];
  const b = line[line.length - 1];
  if (addDays(a.date, CHANGE_MIN_DAYS) > b.date) return null;
  return round(b.value - a.value, 2);
}

interface MetricSummary {
  values: DayValue[];
  trend: DayValue[];
  latest: number | null;
  change: number | null;
}

interface ZoneSummary {
  zone: Zone;
  latestKg: number | null;
  change: number | null;
  left: number | null;
  right: number | null;
  weeks: { start: string; muscleKg: number | null; sets: number }[];
}

export interface BodySummary {
  from: string;
  to: string;
  metrics: Record<Metric, MetricSummary>;
  /** [] when no measure has zones */
  zones: ZoneSummary[];
  /** sets of exercises with no muscle group, in the listed weeks (whole Monday-to-Sunday weeks) */
  uncountedSets: number;
  lastMeasureAt: number | null;
}

const sum = (a: number | null, b: number | null) => (a === null || b === null ? null : round(a + b, 2));

/** Left and right muscle mass of each zone on a day (null for the trunk, which is one piece). */
const ZONE_MUSCLE: Record<Zone, (m: BodyMeasure) => { total: number | null; left: number | null; right: number | null }> = {
  arms: (m) => ({ total: sum(m.laMuscleKg, m.raMuscleKg), left: m.laMuscleKg, right: m.raMuscleKg }),
  trunk: (m) => ({ total: m.trunkMuscleKg, left: null, right: null }),
  legs: (m) => ({ total: sum(m.llMuscleKg, m.rlMuscleKg), left: m.llMuscleKg, right: m.rlMuscleKg }),
};

const METRIC_OF_MEASURE: Record<Exclude<Metric, 'weight'>, (m: BodyMeasure) => number | null> = {
  fat: (m) => m.fatPct,
  muscle: (m) => m.muscleKg,
  water: (m) => m.waterPct,
  visceral: (m) => m.visceral,
};

const valuesOf = (days: BodyMeasure[], pick: (m: BodyMeasure) => number | null): DayValue[] => {
  const out: DayValue[] = [];
  for (const m of days) {
    const value = pick(m);
    if (value !== null) out.push({ date: m.date, value });
  }
  return out;
};

/** Sets done from `from` to `to`, per zone and week (`start` = the Monday), and those whose exercise has no muscle group. */
function setsByZone(db: DatabaseSync, userId: number, from: string, to: string) {
  const rows = db
    .prepare(
      `SELECT ss.local_date AS date, e.muscle_group AS grp, COUNT(*) AS n
       FROM session_sets s
       JOIN sessions ss ON ss.id = s.session_id
       LEFT JOIN exercises e ON e.id = s.exercise_id
       WHERE ss.user_id = ? AND ss.local_date >= ? AND ss.local_date <= ?
       GROUP BY ss.local_date, e.muscle_group`,
    )
    .all(userId, from, to) as unknown as { date: string; grp: string | null; n: number }[];
  const perWeek = new Map<string, Record<Zone, number>>();
  let uncounted = 0;
  for (const r of rows) {
    const zones = ZONES.filter((z) => r.grp === 'full-body' || (ZONE_GROUPS[z] as string[]).includes(r.grp ?? ''));
    if (zones.length === 0) {
      uncounted += r.n;
      continue;
    }
    const start = weekBounds(r.date).start;
    const week = perWeek.get(start) ?? { arms: 0, trunk: 0, legs: 0 };
    for (const z of zones) week[z] += r.n;
    perWeek.set(start, week);
  }
  return { perWeek, uncounted };
}

/** Trends of the member's body figures over a period, and their muscle mass by zone against the sets trained each week. */
export function bodySummary(db: DatabaseSync, userId: number, o: { from?: string | null; to: string }): BodySummary {
  const to = o.to;
  let from = o.from ?? null;
  if (from === null) {
    const first = db
      .prepare(
        `SELECT MIN(d) AS d FROM (SELECT MIN(local_date) AS d FROM body_weights WHERE user_id = ?
         UNION ALL SELECT MIN(local_date) AS d FROM body_measures WHERE user_id = ?)`,
      )
      .get(userId, userId) as { d: string | null };
    from = first.d !== null && first.d < to ? first.d : to;
  }
  // a trend on the first day needs the 6 days before it
  const lookback = addDays(from, 1 - TREND_DAYS);
  const days = dayMeasures(db, userId, { from: lookback, to });
  const inPeriod = (v: DayValue) => v.date >= from;

  const sources: Record<Metric, DayValue[]> = {
    weight: listBodyWeights(db, userId, { from: lookback, to }).map((w) => ({ date: w.date, value: w.kg })),
    fat: valuesOf(days, METRIC_OF_MEASURE.fat),
    muscle: valuesOf(days, METRIC_OF_MEASURE.muscle),
    water: valuesOf(days, METRIC_OF_MEASURE.water),
    visceral: valuesOf(days, METRIC_OF_MEASURE.visceral),
  };
  const metrics = {} as Record<Metric, MetricSummary>;
  for (const metric of METRICS) {
    const trend = trendLine(sources[metric], from, to);
    metrics[metric] = {
      values: sources[metric].filter(inPeriod),
      trend,
      latest: trend.length > 0 ? trend[trend.length - 1].value : null,
      change: changeOf(trend),
    };
  }

  const periodDays = days.filter((m) => m.date >= from);
  const hasZones = periodDays.some((m) => ZONES.some((z) => { const d = ZONE_MUSCLE[z](m); return d.total !== null || d.left !== null || d.right !== null; }));
  // the weeks are listed whole: their sets (and so the uncounted ones) run from the first Monday to the last Sunday
  const { perWeek, uncounted } = setsByZone(db, userId, weekBounds(from).start, weekBounds(to).end);
  const zones: ZoneSummary[] = hasZones
    ? ZONES.map((zone) => {
        const series = valuesOf(days, (m) => ZONE_MUSCLE[zone](m).total);
        const trend = trendLine(series, from, to);
        const weeks: ZoneSummary['weeks'] = [];
        for (let start = weekBounds(from).start; start <= to; start = addDays(start, 7)) {
          const end = addDays(start, 6);
          weeks.push({ start, muscleKg: trendAt(series, end < to ? end : to), sets: perWeek.get(start)?.[zone] ?? 0 });
        }
        const side = periodDays.map((m) => ZONE_MUSCLE[zone](m)).filter((d) => d.left !== null && d.right !== null).pop();
        return {
          zone,
          latestKg: trend.length > 0 ? trend[trend.length - 1].value : null,
          change: changeOf(trend),
          left: side?.left ?? null,
          right: side?.right ?? null,
          weeks,
        };
      })
    : [];

  const last = db.prepare('SELECT MAX(measured_at) AS at FROM body_measures WHERE user_id = ?').get(userId) as { at: number | null };
  return { from, to, metrics, zones, uncountedSets: uncounted, lastMeasureAt: last.at };
}
