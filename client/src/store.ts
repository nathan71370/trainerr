import { create } from 'zustand';
import { api, localDate, type ExerciseInput, type ItemInput } from './api';
import { buildSteps, completeSet, endWarmup, extendRest, skipExercise, skipRest, startRun, warmupLines, type RunState, type Step } from './runner';
import type { Bootstrap, Exercise, PerformedSet, Profile, Workout } from './types';

export type Screen =
  | { name: 'home' }
  | { name: 'run' }
  | { name: 'history' }
  | { name: 'stats' }
  | { name: 'weekly' }
  | { name: 'workouts' }
  | { name: 'workout'; id: number | null }
  | { name: 'exercises' }
  | { name: 'exercise'; id: number | null }
  | { name: 'settings' };

export interface Summary {
  workoutName: string;
  xp: number;
  profile: Profile;
  previousLevel: number;
  setsDone: number;
  durationSeconds: number;
  hints: string[];
}

interface State {
  boot: Bootstrap | null;
  error: string | null;
  screen: Screen;
  run: RunState | null;
  summary: Summary | null;
  toast: { text: string; error?: boolean } | null;

  load(): Promise<void>;
  go(screen: Screen): void;
  notify(text: string, error?: boolean): void;

  startWorkout(workoutId: number): void;
  steps(): Step[];
  endWarmup(): void;
  completeSet(result: PerformedSet): void;
  skipRest(): void;
  extendRest(seconds: number): void;
  skipExercise(): void;
  abandon(): void;
  finish(): Promise<void>;
  closeSummary(): void;

  saveExercise(id: number | null, input: ExerciseInput, file?: File | null, removeMedia?: boolean): Promise<Exercise>;
  deleteExercise(id: number): Promise<void>;
  saveWorkout(id: number | null, input: { name: string; subtitle: string; warmup: string; items: ItemInput[] }): Promise<Workout>;
  deleteWorkout(id: number): Promise<void>;
  setSchedule(days: (number | null)[]): Promise<void>;
  setRest(restSeconds: number): Promise<void>;
  deleteSession(id: number): Promise<void>;
}

const RUN_KEY = 'trainerr.run';

function loadRun(): RunState | null {
  try {
    const raw = localStorage.getItem(RUN_KEY);
    if (!raw) return null;
    const r = JSON.parse(raw) as RunState;
    // a session forgotten for more than 6 h is not resumed
    if (Date.now() - r.startedAt > 6 * 3600 * 1000) return null;
    return r;
  } catch {
    return null;
  }
}
function persistRun(run: RunState | null): void {
  try {
    if (run) localStorage.setItem(RUN_KEY, JSON.stringify(run));
    else localStorage.removeItem(RUN_KEY);
  } catch {
    /* storage unavailable */
  }
}

const msg = (e: unknown) => (e instanceof Error ? e.message : 'erreur inconnue');

/** True while a finished session is being sent: a second tap on the last set must not send it twice. */
let finishing = false;

export const useStore = create<State>((set, get) => ({
  boot: null,
  error: null,
  screen: { name: 'home' },
  run: null,
  summary: null,
  toast: null,

  async load() {
    try {
      const boot = await api.bootstrap();
      const run = loadRun();
      const runStillValid = run && boot.workouts.some((w) => w.id === run.workoutId) && run.phase !== 'done';
      set({ boot, error: null, run: runStillValid ? run : null, screen: runStillValid ? { name: 'run' } : get().screen });
      if (!runStillValid) persistRun(null);
    } catch (e) {
      set({ error: msg(e) });
    }
  },

  go(screen) {
    set({ screen });
    window.scrollTo(0, 0);
  },

  notify(text, error) {
    set({ toast: { text, error } });
    window.setTimeout(() => set((s) => (s.toast?.text === text ? { toast: null } : {})), 2800);
  },

  startWorkout(workoutId) {
    const workout = get().boot?.workouts.find((w) => w.id === workoutId);
    const run = startRun(workoutId, Date.now(), warmupLines(workout?.warmup).length > 0);
    persistRun(run);
    set({ run, summary: null, screen: { name: 'run' } });
  },

  steps() {
    const { boot, run } = get();
    if (!boot || !run) return [];
    const w = boot.workouts.find((x) => x.id === run.workoutId);
    return w ? buildSteps(w, boot.exercises) : [];
  },

  endWarmup() {
    const { run } = get();
    if (!run) return;
    const next = endWarmup(run);
    persistRun(next);
    set({ run: next });
  },
  completeSet(result) {
    const { run, boot } = get();
    if (!run || !boot) return;
    const next = completeSet(run, get().steps(), result, Date.now(), boot.settings.restSeconds);
    persistRun(next);
    set({ run: next });
    if (next.phase === 'done') void get().finish();
  },
  skipRest() {
    const { run } = get();
    if (!run) return;
    const next = skipRest(run);
    persistRun(next);
    set({ run: next });
  },
  extendRest(seconds) {
    const { run } = get();
    if (!run) return;
    const next = extendRest(run, seconds);
    persistRun(next);
    set({ run: next });
  },
  skipExercise() {
    const { run } = get();
    if (!run) return;
    const next = skipExercise(run, get().steps());
    persistRun(next);
    set({ run: next });
    if (next.phase === 'done') void get().finish();
  },
  abandon() {
    persistRun(null);
    set({ run: null, screen: { name: 'home' } });
  },

  async finish() {
    const { run, boot } = get();
    if (!run || !boot) return;
    const workout = boot.workouts.find((w) => w.id === run.workoutId);
    if (run.log.length === 0 || !workout) {
      get().abandon();
      get().notify('Séance abandonnée, rien à enregistrer.');
      return;
    }
    // one save at a time: the run stays on screen until the server has answered
    if (finishing) return;
    finishing = true;
    const finishedAt = Date.now();
    try {
      const res = await api.finishSession({ workoutId: run.workoutId, date: localDate(), startedAt: run.startedAt, finishedAt, sets: run.log });
      const summary: Summary = {
        workoutName: workout.name,
        xp: res.xp,
        profile: res.profile,
        previousLevel: boot.profile.level,
        setsDone: run.log.length,
        durationSeconds: Math.round((finishedAt - run.startedAt) / 1000),
        hints: progressionHints(workout, boot.exercises, run),
      };
      persistRun(null);
      set({ run: null, summary });
      await get().load();
    } catch (e) {
      get().notify(`Enregistrement impossible : ${msg(e)}`, true);
    } finally {
      finishing = false;
    }
  },
  closeSummary() {
    set({ summary: null, screen: { name: 'home' } });
  },

  async saveExercise(id, input, file, removeMedia) {
    let ex = id === null ? await api.createExercise(input) : await api.updateExercise(id, input);
    if (removeMedia && ex.media && !input.mediaUrl) ex = await api.removeMedia(ex.id);
    if (file) ex = await api.uploadMedia(ex.id, file);
    await get().load();
    return ex;
  },
  async deleteExercise(id) {
    await api.deleteExercise(id);
    await get().load();
  },
  async saveWorkout(id, input) {
    const w = id === null ? await api.createWorkout(input) : await api.updateWorkout(id, input);
    await get().load();
    return w;
  },
  async deleteWorkout(id) {
    await api.deleteWorkout(id);
    await get().load();
  },
  async setSchedule(days) {
    await api.setSchedule(days);
    await get().load();
  },
  async setRest(restSeconds) {
    await api.setSettings({ restSeconds });
    await get().load();
  },
  async deleteSession(id) {
    await api.deleteSession(id);
    await get().load();
  },
}));

/** Progression tips: every set of an exercise at the top of the range → increase the weight. */
export function progressionHints(workout: Workout, exercises: Exercise[], run: RunState): string[] {
  const hints: string[] = [];
  for (const item of workout.items) {
    const ex = exercises.find((e) => e.id === item.exerciseId);
    if (!ex || !ex.weighted || item.targetMax === null) continue;
    const sets = run.log.filter((s) => s.exerciseId === item.exerciseId);
    if (sets.length < item.sets) continue;
    const value = (s: PerformedSet) => (ex.mode === 'time' ? s.seconds : s.reps) ?? 0;
    if (sets.every((s) => value(s) >= item.targetMax!)) {
      hints.push(`${ex.name} : haut de la fourchette sur toutes les séries, augmente la charge au prochain palier.`);
    }
  }
  return hints;
}

export const selectWorkout = (s: State, id: number | null | undefined) => (id == null ? undefined : s.boot?.workouts.find((w) => w.id === id));
export const selectExercise = (s: State, id: number | null | undefined) => (id == null ? undefined : s.boot?.exercises.find((e) => e.id === id));
