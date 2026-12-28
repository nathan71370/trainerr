/**
 * Conversion of a Trainerr session to Garmin Connect: a strength
 * activity created by hand, then the detail of its sets.
 * Everything is pure here; network calls go through the Python bridge (garminBridge.ts).
 */
import { SEED_EXERCISES } from './seed.ts';

export interface GarminExercise {
  category: string;
  /** null = Garmin shows the generic name of the category */
  name: string | null;
}

/** One figure = one movement: it is what designates the Garmin exercise. Also the list of pairs the catalogue may use. */
export const BY_ANIM: Record<string, [string, string]> = {
  pullup: ['PULL_UP', 'PULL_UP'],
  chinup: ['PULL_UP', 'CHIN_UP'],
  'negative-pullup': ['PULL_UP', 'PULL_UP'],
  row: ['ROW', 'ONE_ARM_BENT_OVER_ROW'],
  'chest-row': ['ROW', 'CHEST_SUPPORTED_DUMBBELL_ROW'],
  'inverted-row': ['ROW', 'INVERTED_ROW'],
  'reverse-fly': ['LATERAL_RAISE', 'BENT_OVER_LATERAL_RAISE'],
  'incline-curl': ['CURL', 'INCLINE_DUMBBELL_BICEPS_CURL'],
  // usually done with an EZ bar: the weight noted is the total weight
  'standing-curl': ['CURL', 'STANDING_EZ_BAR_BICEPS_CURL'],
  'hammer-curl': ['CURL', 'DUMBBELL_HAMMER_CURL'],
  'leg-raise': ['LEG_RAISE', 'HANGING_LEG_RAISE'],
  'ab-wheel': ['CORE', 'KNEELING_AB_WHEEL'],
  dip: ['TRICEPS_EXTENSION', 'BODY_WEIGHT_DIP'],
  'incline-press': ['BENCH_PRESS', 'INCLINE_DUMBBELL_BENCH_PRESS'],
  'shoulder-press': ['SHOULDER_PRESS', 'SEATED_DUMBBELL_SHOULDER_PRESS'],
  'lateral-raise': ['LATERAL_RAISE', 'DUMBBELL_LATERAL_RAISE'],
  'triceps-extension': ['TRICEPS_EXTENSION', 'OVERHEAD_DUMBBELL_TRICEPS_EXTENSION'],
  'deficit-pushup': ['PUSH_UP', 'PUSH_UP'],
  plank: ['PLANK', 'PLANK'],
  'long-plank': ['PLANK', 'EXTENDED_PLANK'],
  'bulgarian-split-squat': ['LUNGE', 'DUMBBELL_BULGARIAN_SPLIT_SQUAT'],
  rdl: ['DEADLIFT', 'DUMBBELL_STRAIGHT_LEG_DEADLIFT'],
  'goblet-squat': ['SQUAT', 'GOBLET_SQUAT'],
  'calf-raise': ['CALF_RAISE', 'SINGLE_LEG_STANDING_CALF_RAISE'],
};

/** Exercises deleted since: the history only keeps their name. */
const ANIM_BY_NAME = new Map<string, string>([...SEED_EXERCISES.map((e) => [e.name, e.anim] as [string, string]), ['Rowing haltère à un bras', 'row']]);

export interface ExerciseLabelSource {
  /** Garmin pair stored on the exercise row (catalogue entries); null for personal exercises */
  garminCategory: string | null;
  garminName: string | null;
  /** the exercise row belongs to the catalogue (has a slug): its figure never decides the label */
  catalogue: boolean;
  anim: string | null;
  name: string;
}

/**
 * Label of an exercise: the row's own pair when it has one; a catalogue row without one is generic
 * (a reused figure of a merely similar movement must not decide); otherwise the figure, then the
 * name of a deleted built-in exercise (personal and deleted exercises keep this rule).
 */
export function garminExercise(ex: ExerciseLabelSource): GarminExercise {
  if (ex.garminCategory) return { category: ex.garminCategory, name: ex.garminName };
  if (ex.catalogue) return { category: 'TOTAL_BODY', name: null };
  const hit = BY_ANIM[ex.anim ?? ''] ?? BY_ANIM[ANIM_BY_NAME.get(ex.name) ?? ''];
  // Garmin refuses an unknown category; a null name under a valid category is accepted.
  return hit ? { category: hit[0], name: hit[1] } : { category: 'TOTAL_BODY', name: null };
}

export interface SyncSession {
  id: number;
  workoutName: string;
  subtitle: string;
  startedAt: number;
  finishedAt: number;
}

export interface SyncSet {
  exerciseName: string;
  anim: string | null;
  garminCategory: string | null;
  garminName: string | null;
  catalogue: boolean;
  reps: number | null;
  seconds: number | null;
  weight: number | null;
  /** end of the set (ms); null for sessions from before the timestamps */
  doneAt: number | null;
}

export interface GarminSet {
  exercises: { category: string; name: string | null; probability: number }[];
  duration: number;
  repetitionCount?: number;
  weight?: number;
  setType: 'ACTIVE' | 'REST';
  startTime: string;
  wktStepIndex: number;
  messageIndex: number;
}

/** Local time "2026-12-02T18:35:22.000" in the given time zone. */
export function localStart(ms: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms));
  const p = (t: string) => parts.find((x) => x.type === t)?.value ?? '00';
  return `${p('year')}-${p('month')}-${p('day')}T${p('hour')}:${p('minute')}:${p('second')}.000`;
}

export function activityName(s: SyncSession): string {
  return s.subtitle ? `${s.workoutName} : ${s.subtitle}` : s.workoutName;
}

export const durationSeconds = (s: SyncSession) => Math.max(1, Math.round((s.finishedAt - s.startedAt) / 1000));

/** Garmin activity type of a session; only a strength activity carries sets. */
export type ActivityKind = 'strength_training' | 'pilates' | 'indoor_cycling';

export function buildActivity(s: SyncSession, timeZone: string, kind: ActivityKind = 'strength_training') {
  return {
    activityTypeDTO: { typeKey: kind },
    accessControlRuleDTO: { typeId: 2, typeKey: 'private' },
    timeZoneUnitDTO: { unitKey: timeZone },
    activityName: activityName(s),
    metadataDTO: { autoCalcCalories: true },
    summaryDTO: { startTimeLocal: localStart(s.startedAt, timeZone), distance: 0, duration: durationSeconds(s) },
  };
}

/** Garmin expects GMT time, to the tenth of a second. */
const gmt = (ms: number) => `${new Date(ms).toISOString().slice(0, 19)}.0`;

/** Estimated effort time of a set: its timer, otherwise ~3 s per repetition. */
function effortMs(s: SyncSet): number {
  if (s.seconds !== null) return Math.max(1, s.seconds) * 1000;
  return Math.min(60, Math.max(10, (s.reps ?? 10) * 3)) * 1000;
}

/** End of each set: the recorded time if it makes sense, otherwise an even spread. */
function endTimes(session: SyncSession, sets: SyncSet[]): number[] {
  const stamps = sets.map((s) => s.doneAt);
  const coherent = stamps.every((t, i) => t !== null && t >= session.startedAt && t <= session.finishedAt + 1000 && (i === 0 || t >= (stamps[i - 1] as number)));
  if (coherent) return stamps as number[];
  const span = Math.max(sets.length * 1000, session.finishedAt - session.startedAt);
  return sets.map((_, i) => session.startedAt + Math.round((span * (i + 1)) / sets.length));
}

export function buildExerciseSets(session: SyncSession, sets: SyncSet[]): { exerciseSets: GarminSet[] } {
  const ends = endTimes(session, sets);
  const out: GarminSet[] = [];
  let cursor = session.startedAt;
  let step = -1;
  let previous: string | null = null;
  sets.forEach((s, i) => {
    if (s.exerciseName !== previous) step += 1;
    previous = s.exerciseName;
    const end = Math.max(ends[i], cursor + 1000);
    const start = Math.max(cursor, end - effortMs(s));
    if (i > 0 && start > cursor) {
      out.push({ exercises: [], duration: Math.round((start - cursor) / 1000), setType: 'REST', startTime: gmt(cursor), wktStepIndex: step, messageIndex: out.length });
    }
    const ex = garminExercise({ garminCategory: s.garminCategory, garminName: s.garminName, catalogue: s.catalogue, anim: s.anim, name: s.exerciseName });
    out.push({
      // non-zero probability: at 0, Garmin Connect shows "Unknown"
      exercises: [{ category: ex.category, name: ex.name, probability: 100 }],
      duration: Math.round((end - start) / 1000),
      repetitionCount: s.reps ?? 0,
      weight: s.weight ? Math.round(s.weight * 1000) : 0,
      setType: 'ACTIVE',
      startTime: gmt(start),
      wktStepIndex: step,
      messageIndex: out.length,
    });
    cursor = end;
  });
  return { exerciseSets: out };
}
