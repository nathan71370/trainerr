export type Mode = 'reps' | 'time';

/** Same lists as server/src/catalog/types.ts (library.test.ts checks they match). */
export const MUSCLE_GROUPS = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'quadriceps', 'hamstrings', 'glutes', 'calves', 'core', 'full-body'] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];
export const EQUIPMENT = ['bodyweight', 'dumbbells', 'barbell', 'ez-bar', 'bench', 'pull-up-bar', 'dip-station', 'bands', 'kettlebell', 'ab-wheel', 'cable', 'machine', 'smith', 'leg-press', 'reformer', 'reformer-box', 'exercise-bike'] as const;
export type Equipment = (typeof EQUIPMENT)[number];

/** Same lists and constant as server/src/catalog/types.ts (library.test.ts checks they match). */
export const DISCIPLINES = ['strength', 'pilates', 'cardio'] as const;
export type Discipline = (typeof DISCIPLINES)[number];
/** What a set is loaded with: kilograms, springs of a reformer, or nothing. */
export type LoadKind = 'kg' | 'springs' | 'none';
/** Springs of a reformer: a set uses 0 to MAX_SPRINGS of them. */
export const MAX_SPRINGS = 5;

/** Machines a gym may or may not have: not part of a plain gym, the member ticks the ones theirs has. */
export const GYM_EXTRAS = ['reformer', 'reformer-box', 'exercise-bike'] as const satisfies readonly Equipment[];
export type EquipmentProfile = { mode: 'gym'; extras?: Equipment[] } | { mode: 'home'; items: Equipment[] };

/** What a weighted exercise is loaded on (same list as server/src/gear.ts). `dumbbells`: a pair, the logged weight is one dumbbell's; `dumbbell`: a single one. */
export const IMPLEMENTS = ['barbell', 'ez-bar', 'dumbbells', 'dumbbell', 'none'] as const;
export type Implement = (typeof IMPLEMENTS)[number];

/** Discs of one weight; `count`: how many the member owns in total. */
export interface Plate {
  kg: number;
  count: number;
}

/** The member's bars and discs, in kg; null = they do not have that bar. `dumbbell`: one handle with its collars. */
export interface Gear {
  barbell: number | null;
  ezBar: number | null;
  dumbbell: number | null;
  plates: Plate[];
}

/** The body weight noted on a day (private to its member). */
export interface BodyWeight {
  /** local YYYY-MM-DD */
  date: string;
  kg: number;
  /** `manual`, or the name of an import */
  source: string;
}

/** Same as server/src/body.ts: the member's body trends over a period (private, own stats only). */
export type BodyMetric = 'weight' | 'fat' | 'muscle' | 'water' | 'visceral';
export type BodyZone = 'arms' | 'trunk' | 'legs';

export interface BodyDayValue {
  date: string;
  value: number;
}

export interface BodyMetricSummary {
  /** the day values of the period */
  values: BodyDayValue[];
  /** mean of the 7 days ending each day (at least 3 values), one point per day that has one */
  trend: BodyDayValue[];
  latest: number | null;
  /** last trend minus first, null under 14 days between them */
  change: number | null;
}

export interface BodyZoneSummary {
  zone: BodyZone;
  latestKg: number | null;
  change: number | null;
  /** muscle of the left and right limb at the last measure that has both (null for the trunk) */
  left: number | null;
  right: number | null;
  /** one per week of the period (`start` = the Monday): muscle trend at its end, sets done on the zone */
  weeks: { start: string; muscleKg: number | null; sets: number }[];
}

export interface BodySummary {
  from: string;
  to: string;
  metrics: Record<BodyMetric, BodyMetricSummary>;
  /** [] when no measure has zones */
  zones: BodyZoneSummary[];
  /** sets of exercises with no muscle group, in the listed weeks */
  uncountedSets: number;
  /** ms of the last scale measure, null without any */
  lastMeasureAt: number | null;
}

export interface Exercise {
  id: number;
  name: string;
  muscles: string;
  mode: Mode;
  weighted: boolean;
  unilateral: boolean;
  notes: string;
  /** `/media/xxx.png` (uploaded file) or external http(s) URL */
  media: string | null;
  /** slug of an animated figure of the catalogue (client/src/anim) */
  anim: string | null;
  builtin: boolean;
  /** catalogue exercises only; a member's own exercise has null, null and [] */
  slug: string | null;
  group: MuscleGroup | null;
  equipment: Equipment[];
  /** 'strength' for a member's own exercise */
  discipline: Discipline;
  /** a member's own exercise: 'kg' when weighted, else 'none' */
  load: LoadKind;
  /** springs exercises of the catalogue only: the springs a new item starts with */
  defaultSprings: number | null;
}

export interface WorkoutItem {
  id: number;
  exerciseId: number;
  position: number;
  sets: number;
  /** null/null = "to the max" */
  targetMin: number | null;
  targetMax: number | null;
  weight: number | null;
  /** rest after each set of this exercise, in seconds; null or absent = the general rest of the settings; 0 = straight on */
  restSeconds?: number | null;
  /** a free instruction for this exercise in this workout (« pieds surélevés ») */
  note?: string;
  /** what it is loaded on; null or absent = automatic, from the exercise's equipment */
  implement?: Implement | null;
  /** superset: done back to back with the next exercise of the workout, the rest only comes after the pair (see superset.ts) */
  superset?: boolean;
  /** springs exercises only: the springs planned, 0 to MAX_SPRINGS; null or absent = not set */
  springs?: number | null;
}

export interface Workout {
  id: number;
  name: string;
  subtitle: string;
  /** warm-up before the first set, one step per line; empty = no warm-up */
  warmup: string;
  items: WorkoutItem[];
}

export interface Profile {
  totalXp: number;
  level: number;
  levelXp: number;
  levelNeeded: number;
  sessions: number;
}

export interface SessionSummary {
  id: number;
  workoutId: number | null;
  workoutName: string;
  date: string;
  startedAt: number;
  finishedAt: number;
  durationSeconds: number;
  xp: number;
  setsDone: number;
}

export interface SessionSet {
  /** absent in answers cached before sets could be corrected */
  id?: number;
  exerciseId: number | null;
  exerciseName: string;
  setIndex: number;
  reps: number | null;
  seconds: number | null;
  weight: number | null;
  /** springs of a set on a reformer; null on any other set */
  springs: number | null;
  /** of the set's exercise ('strength' when it was deleted since); absent in answers cached before Pilates */
  discipline?: Discipline;
  /** end of the set (ms); null for sessions from before the timestamps */
  doneAt: number | null;
}

export interface SessionDetail extends SessionSummary {
  sets: SessionSet[];
  /** records beaten by this session (0 on sessions from before records were counted) */
  records?: number;
  /** whose session it is (a member may open any member's session) */
  member?: { id: number; name: string };
  likes?: number;
  /** liked by the member signed in */
  liked?: boolean;
}

/** A finished session in the activity feed (GET /api/feed), newest first. */
export interface FeedItem {
  id: number;
  member: { id: number; name: string; level: number };
  workoutName: string;
  /** local YYYY-MM-DD */
  date: string;
  finishedAt: number;
  durationSeconds: number;
  setsDone: number;
  /** kg (reps × weight), 0 without weights; springs and the bike never count */
  volume: number;
  /** distinct exercises of the session */
  exercises: number;
  /** no set of a Pilates or cardio exercise */
  strengthOnly: boolean;
  xp: number;
  records: number;
  likes: number;
  /** liked by the member signed in */
  liked: boolean;
  /** the member signed in's own session: cannot be liked */
  mine: boolean;
}

/** A page of the feed: `next` is an opaque cursor to pass back as `before`, null at the end. */
export interface FeedPage {
  items: FeedItem[];
  next: string | null;
}

export interface PerformedSet {
  reps: number | null;
  seconds: number | null;
  weight: number | null;
  /** springs of a set on a reformer; null or absent on any other set (and on sets kept from before) */
  springs?: number | null;
}

/** The signed-in member (the local one without sign-in). */
export interface Me {
  id: number;
  name: string;
  isAdmin: boolean;
}

/** A member, as listed by GET /api/members (oneself included, already sorted). */
export interface Member {
  id: number;
  name: string;
  level: number;
  sessions: number;
  /** finished sessions this week (Monday → Sunday of the date asked) */
  weekSessions: number;
  /** XP earned this week; back to 0 every Monday */
  weekXp: number;
  /** personal records beaten this week */
  weekRecords: number;
  /** weeks in a row with at least one session, this one included when it has one */
  streakWeeks: number;
}

/** A member's page (GET /api/members/:id): card, level and their 20 newest sessions. */
export interface MemberDetail {
  member: Member;
  profile: Profile;
  recentSessions: FeedItem[];
}

/** A member's program, read-only (GET /api/members/:id/program). */
export interface MemberProgram {
  workouts: Workout[];
  /** Monday = index 0 */
  schedule: (number | null)[];
  exercises: Exercise[];
}

/** A personal MCP token; its secret is only given once, on creation. */
export interface McpToken {
  id: number;
  label: string;
  createdAt: number;
  lastUsedAt: number | null;
}

/** Which notifications the member gets, on all their devices. `sessions`: 'all', or the members who notify. */
export interface NotificationPrefs {
  sessions: 'all' | number[];
  likes: boolean;
  /** my automatic weekly review is ready */
  review: boolean;
}

export interface Bootstrap {
  /** `none`: one local member, no sign-in */
  authMode: 'none' | 'oidc';
  /** link to the member's account page at the sign-in provider; null without sign-in or when it has none */
  accountHref: string | null;
  /** where the home button of the header leads (a start page listing the apps); null = no button */
  homeHref: string | null;
  me: Me;
  /** equipment: null = never chosen */
  settings: { restSeconds: number; equipment: EquipmentProfile | null; gear: Gear; notifications: NotificationPrefs };
  /** the latest body weight noted; null when none */
  bodyWeight: { date: string; kg: number } | null;
  /** Web Push key; null without sign-in or when the server cannot send notifications */
  push: { publicKey: string } | null;
  /** AI coach: null when the server has it switched off (no SECRET_KEY) */
  ai: { configured: boolean } | null;
  /** the stored AI analysis in three facts (null: none, or no AI coach); `auto` = the weekly review that came by itself */
  aiReview: { createdAt: number; pending: number; trigger: 'manual' | 'auto' } | null;
  /** body weight read from Google Health: null when the server is not set up for it */
  googleHealth: { connected: boolean } | null;
  /** Renpho scale: null when the server is not set up for it */
  renpho: { connected: boolean } | null;
  exercises: Exercise[];
  workouts: Workout[];
  /** Monday = index 0; workout id or null (rest) */
  schedule: (number | null)[];
  today: { date: string; weekday: number; workoutId: number | null; sessionId: number | null };
  profile: Profile;
  recentSessions: SessionSummary[];
  lastPerformance: Record<string, { date: string; sets: PerformedSet[] }>;
}

/** Difference with the previous week; `pct` is null when starting from zero. */
export interface Delta {
  abs: number;
  pct: number | null;
}

export interface BestSet {
  weight: number | null;
  reps: number | null;
  seconds: number | null;
  /** weekly review: only on a set done on springs */
  springs?: number;
}

export type Tendance = 'progression' | 'stable' | 'recul' | 'nouveau' | 'absent';

export interface WeekBlock {
  /** Monday */
  start: string;
  /** Sunday */
  end: string;
  sessionsDone: number;
  sessionsPlanned: number;
  xp: number;
  sessions: { id: number; workoutId: number | null; workoutName: string; date: string; durationSeconds: number; xp: number; setsDone: number }[];
  totals: { sets: number; reps: number; seconds: number; volumeKg: number; durationSeconds: number };
}

export interface ExerciseWeek {
  sets: number;
  reps: number;
  seconds: number;
  volumeKg: number;
  best: BestSet | null;
}

export interface WeeklyExercise {
  exerciseId: number | null;
  name: string;
  kind: 'charge' | 'reps' | 'temps';
  discipline: Discipline;
  tendance: Tendance;
  week: ExerciseWeek | null;
  previous: ExerciseWeek | null;
  delta: Record<'sets' | 'reps' | 'seconds' | 'volumeKg' | 'bestWeight' | 'bestReps' | 'bestSeconds', Delta> | null;
}

/** Weekly review (GET /api/stats/weekly). */
export interface WeeklySummary {
  date: string;
  week: WeekBlock;
  previous: WeekBlock;
  delta: Record<'sessionsDone' | 'xp' | 'sets' | 'reps' | 'seconds' | 'volumeKg' | 'durationSeconds', Delta>;
  exercises: WeeklyExercise[];
  records: { exerciseId: number | null; name: string; date: string; best: BestSet; previousBest: BestSet }[];
}

export interface StatsTotals {
  sessions: number;
  sets: number;
  reps: number;
  seconds: number;
  volumeKg: number;
  durationSeconds: number;
  xp: number;
}

export interface StatsBucket extends StatsTotals {
  start: string;
  end: string;
  /** week or month cut by an edge of the period */
  partial: boolean;
}

export interface StatsPoint {
  date: string;
  sessionId: number;
  sets: number;
  reps: number;
  seconds: number;
  volumeKg: number;
  best: BestSet | null;
  /** own stats, on an exercise with `bodyLoad`: the body weight (kg) at the date of that session */
  bodyKg?: number;
}

export interface StatsExercise {
  exerciseId: number | null;
  name: string;
  kind: 'charge' | 'reps' | 'temps';
  sessions: number;
  sets: number;
  reps: number;
  seconds: number;
  volumeKg: number;
  best: BestSet | null;
  previousBest: BestSet | null;
  points: StatsPoint[];
  /** own stats only: the body is lifted on this exercise (pull-ups, dips…), each point has its `bodyKg` */
  bodyLoad?: true;
}

/** Stats over a period (GET /api/stats). */
export interface StatsSummary {
  date: string;
  from: string;
  to: string;
  days: number;
  all: boolean;
  granularity: 'week' | 'month';
  totals: StatsTotals;
  previous: { from: string; to: string; totals: StatsTotals } | null;
  delta: Record<keyof StatsTotals, Delta> | null;
  regularity: { weeks: number; activeWeeks: number; sessionsPerWeek: number; plannedPerWeek: number; longestStreak: number; currentStreak: number };
  buckets: StatsBucket[];
  workouts: { workoutId: number | null; name: string; sessions: number; sets: number; volumeKg: number; durationSeconds: number }[];
  exercises: StatsExercise[];
}

/** State of the upload to Garmin Connect (GET /api/garmin). */
export interface GarminStatus {
  /** the Garmin bridge is installed on the server */
  available: boolean;
  connected: boolean;
  name: string | null;
  /** the login is waiting for the two-factor code */
  needsMfa: boolean;
  total: number;
  sent: number;
  pending: number;
  running: boolean;
  progress: { done: number; total: number } | null;
  error: string | null;
}

/** Body weight imported from Google Health (GET /api/google-health). */
export interface GoogleHealthStatus {
  /** the server is set up for it */
  available: boolean;
  connected: boolean;
  /** last import that worked (ms) */
  lastSyncAt: number | null;
  lastError: string | null;
  /** body weights that came from Google Health */
  imported: number;
}

/** The Renpho scale link of the member (GET /api/renpho). */
export interface RenphoStatus {
  /** the server is set up for it */
  available: boolean;
  connected: boolean;
  /** last import that worked in full (ms) */
  lastSyncAt: number | null;
  lastError: string | null;
  /** measurements imported from Renpho */
  measures: number;
  /** how often the server reads by itself, at night: each night, each week, or never */
  auto: RenphoAuto;
}

export type RenphoAuto = 'daily' | 'weekly' | 'manual';

export const WEEKDAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
export const WEEKDAYS_SHORT = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
