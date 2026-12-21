import { create } from 'zustand';
import { api, ApiError, localDate, type ExerciseInput, type ItemInput } from './api';
import { currentPage, loginHref, SignedOutError } from './account';
import { adviceFor, buildSteps, completeSet, endWarmup, extendRest, skipExercise, skipRest, startRun, swapExercise, warmupLines, type RunState, type Step } from './runner';
import type { Report } from './ai';
import type { SettingsPage } from './settingsMenu';
import { fmtWeight } from './format';
import type { Bootstrap, EquipmentProfile, Exercise, Gear, NotificationPrefs, PerformedSet, Profile, Workout } from './types';

export type AiRun = { waiting: boolean; report: Report | null; problem: { text: string; code?: string } | null };
const IDLE_AI_RUN: AiRun = { waiting: false, report: null, problem: null };

export type Screen =
  | { name: 'home' }
  | { name: 'run' }
  | { name: 'history' }
  /** signed-in mode only: everyone's sessions; `session`: shown expanded at the top (link from a notification) */
  | { name: 'feed'; tab?: 'feed' | 'members' | 'mine'; session?: number }
  /** signed-in mode only: a member's page, on one of its three segments */
  | { name: 'member'; id: number; tab?: 'sessions' | 'stats' | 'program' }
  | { name: 'stats' }
  | { name: 'weekly' }
  | { name: 'workouts' }
  | { name: 'workout'; id: number | null }
  | { name: 'aiProgram' }
  | { name: 'aiAnalysis' }
  | { name: 'exercises' }
  | { name: 'exercise'; id: number | null }
  /** `page`: one page of the settings; without it, their menu (on a wide screen, the menu with its first page) */
  | { name: 'settings'; page?: SettingsPage };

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
  /** the run could not be saved because the sign-in expired: login URL to go back with */
  signedOut: string | null;
  /** the run could not be saved for another reason (network, server): kept on the device, to send again */
  saveFailed: boolean;
  /** a finished run is being sent */
  saving: boolean;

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
  /** Replaces the current exercise for the rest of this session only; the program is not changed. */
  swapExercise(exerciseId: number): void;
  abandon(): void;
  finish(): Promise<void>;
  closeSummary(): void;

  saveExercise(id: number | null, input: ExerciseInput, file?: File | null, removeMedia?: boolean): Promise<Exercise>;
  deleteExercise(id: number): Promise<void>;
  saveWorkout(id: number | null, input: { name: string; subtitle: string; warmup: string; items: ItemInput[] }): Promise<Workout>;
  deleteWorkout(id: number): Promise<void>;
  setSchedule(days: (number | null)[]): Promise<void>;
  setRest(restSeconds: number): Promise<void>;
  setEquipment(profile: EquipmentProfile): Promise<void>;
  /** The member's bars and discs; the screen stays as it is (no full reload). */
  setGear(gear: Gear): Promise<void>;
  /** The member's AI key was saved or deleted: other screens read `boot.ai.configured`. */
  setAiConfigured(configured: boolean): void;
  /** The analysis request of this tab: it outlives the screen, so a reopened screen shows the waiting state and then the new report. */
  aiRun: AiRun;
  /** Starts an analysis unless one is already running (never two paid requests at once). */
  analyseAi(): Promise<void>;
  /** On opening the screen: forgets the result of an earlier run (a run still waiting is kept). */
  resetAiRun(): void;
  setNotifications(prefs: NotificationPrefs): Promise<void>;
  deleteSession(id: number): Promise<void>;
  saveName(name: string): Promise<void>;
  copyProgram(memberId: number): Promise<void>;
  /** Reloads the data only: the screen and a run under way stay as they are. */
  refreshBoot(): Promise<void>;
}

/** Each member's run has its own key: one member never overwrites or clears another's run on a shared device. */
const runKey = (memberId: number) => `trainerr.run.${memberId}`;
/** Key of the runs kept before members (a single run for the device). */
const LEGACY_RUN_KEY = 'trainerr.run';

/**
 * A run as kept on the device. `memberId`: whose run it is.
 * `unsaved`: finished at `finishedAt` and being sent, or its save failed: kept until the server has it.
 */
type SavedRun = RunState & { unsaved?: boolean; finishedAt?: number; memberId?: number };

function loadRun(memberId: number): SavedRun | null {
  try {
    const raw = localStorage.getItem(runKey(memberId));
    return raw ? (JSON.parse(raw) as SavedRun) : null;
  } catch {
    return null;
  }
}
function persistRun(memberId: number | undefined, run: SavedRun | null): void {
  if (memberId === undefined) return;
  try {
    if (run) localStorage.setItem(runKey(memberId), JSON.stringify({ ...run, memberId }));
    else localStorage.removeItem(runKey(memberId));
  } catch {
    /* storage unavailable */
  }
}
/**
 * The run kept under the legacy key goes to its member's key: the current member's when it has no member id
 * (kept before members), otherwise the member it names. A run already under that key is newer and wins.
 */
function migrateLegacyRun(currentMemberId: number): void {
  try {
    const raw = localStorage.getItem(LEGACY_RUN_KEY);
    if (!raw) return;
    const run = JSON.parse(raw) as SavedRun;
    const owner = run.memberId ?? currentMemberId;
    if (localStorage.getItem(runKey(owner)) === null) localStorage.setItem(runKey(owner), JSON.stringify({ ...run, memberId: owner }));
    localStorage.removeItem(LEGACY_RUN_KEY);
  } catch {
    /* unreadable or storage unavailable: nothing to move */
  }
}

const msg = (e: unknown) => (e instanceof Error ? e.message : 'erreur inconnue');

/** Whose run is on screen: the member it was started by, else the member signed in. */
const memberOf = (s: State): number | undefined => (s.run as SavedRun | null)?.memberId ?? s.boot?.me.id;

/** True while a finished session is being sent: a second tap on the last set must not send it twice. */
let finishing = false;

export const useStore = create<State>((set, get) => ({
  boot: null,
  error: null,
  screen: { name: 'home' },
  run: null,
  summary: null,
  toast: null,
  signedOut: null,
  saveFailed: false,
  saving: false,
  aiRun: IDLE_AI_RUN,

  async load() {
    try {
      const boot = await api.bootstrap();
      const me = boot.me.id;
      migrateLegacyRun(me);
      const saved = loadRun(me);
      const unsaved = !!saved && saved.phase === 'done' && saved.unsaved === true;
      // a finished run is only kept when its save failed: it is sent again now, however old;
      // a session forgotten for more than 6 h is not resumed
      const runStillValid =
        !!saved && boot.workouts.some((w) => w.id === saved.workoutId) && (unsaved || (saved.phase !== 'done' && Date.now() - saved.startedAt <= 6 * 3600 * 1000));
      const run = runStillValid ? saved : null;
      // the failure of a run still on screen stays shown while it is sent again
      const saveFailed = !!run && run.phase === 'done' && get().saveFailed;
      set({ boot, error: null, signedOut: null, saveFailed, run, screen: run ? { name: 'run' } : get().screen });
      if (!run) persistRun(me, null);
      else if (run.phase === 'done') void get().finish();
    } catch (e) {
      if (e instanceof SignedOutError) {
        // nobody signed in: straight to the sign-in page, which brings back here
        set({ error: null });
        location.assign(loginHref(e.loginUrl, currentPage()));
        return;
      }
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
    const run: SavedRun = { ...startRun(workoutId, Date.now(), warmupLines(workout?.warmup).length > 0), memberId: get().boot?.me.id };
    persistRun(run.memberId, run);
    set({ run, summary: null, screen: { name: 'run' } });
  },

  steps() {
    const { boot, run } = get();
    if (!boot || !run) return [];
    const w = boot.workouts.find((x) => x.id === run.workoutId);
    return w ? buildSteps(w, boot.exercises, run.swaps) : [];
  },

  endWarmup() {
    const { run } = get();
    if (!run) return;
    const next = endWarmup(run);
    persistRun(memberOf(get()), next);
    set({ run: next });
  },
  completeSet(result) {
    const { run, boot } = get();
    if (!run || !boot) return;
    const next = completeSet(run, get().steps(), result, Date.now(), boot.settings.restSeconds);
    persistRun(memberOf(get()), next);
    set({ run: next });
    if (next.phase === 'done') void get().finish();
  },
  skipRest() {
    const { run } = get();
    if (!run) return;
    const next = skipRest(run);
    persistRun(memberOf(get()), next);
    set({ run: next });
  },
  extendRest(seconds) {
    const { run } = get();
    if (!run) return;
    const next = extendRest(run, seconds);
    persistRun(memberOf(get()), next);
    set({ run: next });
  },
  skipExercise() {
    const { run } = get();
    if (!run) return;
    const next = skipExercise(run, get().steps());
    persistRun(memberOf(get()), next);
    set({ run: next });
    if (next.phase === 'done') void get().finish();
  },
  swapExercise(exerciseId) {
    const { run, boot } = get();
    const workout = boot?.workouts.find((w) => w.id === run?.workoutId);
    if (!run || !workout) return;
    const next = swapExercise(run, workout, get().steps(), exerciseId);
    persistRun(memberOf(get()), next);
    set({ run: next });
  },
  abandon() {
    persistRun(memberOf(get()), null);
    set({ run: null, saveFailed: false, signedOut: null, screen: { name: 'home' } });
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
    // a run sent again (after a failure or a sign-in) keeps the time it was really finished at, so the server
    // recognises it (same member, workout and start) and saves it once
    const finishedAt = (run as SavedRun).finishedAt ?? Date.now();
    // kept on the device, marked finished, until the server has it: closing the app now loses nothing
    const memberId = (run as SavedRun).memberId ?? boot.me.id;
    const kept: SavedRun = { ...run, phase: 'done', restEndsAt: null, unsaved: true, finishedAt, memberId };
    persistRun(memberId, kept);
    set({ saving: true });
    try {
      const res = await api.finishSession({ workoutId: run.workoutId, date: localDate(new Date(finishedAt)), startedAt: run.startedAt, finishedAt, sets: run.log });
      const summary: Summary = {
        workoutName: workout.name,
        xp: res.xp,
        profile: res.profile,
        previousLevel: boot.profile.level,
        setsDone: run.log.length,
        durationSeconds: Math.round((finishedAt - run.startedAt) / 1000),
        hints: progressionHints(workout, boot.exercises, run),
      };
      persistRun(memberId, null);
      set({ run: null, summary, saveFailed: false });
      await get().load();
    } catch (e) {
      // the run stays on the device: load() or "Réessayer" sends it again with the same start and end
      if (e instanceof SignedOutError) set({ run: kept, signedOut: e.loginUrl });
      else set({ run: kept, saveFailed: true });
    } finally {
      finishing = false;
      set({ saving: false });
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
  async setEquipment(equipment) {
    await api.setSettings({ equipment });
    await get().load();
  },
  async setGear(gear) {
    const settings = await api.setSettings({ gear });
    set((s) => (s.boot ? { boot: { ...s.boot, settings } } : {}));
  },
  async analyseAi() {
    if (get().aiRun.waiting) return;
    set({ aiRun: { waiting: true, report: null, problem: null } });
    try {
      const report = await api.aiAnalyse();
      set({ aiRun: { waiting: false, report, problem: null } });
    } catch (e) {
      set({ aiRun: { waiting: false, report: null, problem: { text: msg(e), code: e instanceof ApiError ? e.code : undefined } } });
    }
  },
  resetAiRun() {
    if (!get().aiRun.waiting) set({ aiRun: IDLE_AI_RUN });
  },
  setAiConfigured(configured) {
    const boot = get().boot;
    if (boot?.ai) set({ boot: { ...boot, ai: { configured } } });
  },
  async setNotifications(notifications) {
    await api.setSettings({ notifications });
    await get().load();
  },
  async deleteSession(id) {
    await api.deleteSession(id);
    await get().load();
  },
  async saveName(name) {
    const me = await api.setName(name);
    set((s) => (s.boot ? { boot: { ...s.boot, me } } : {}));
  },
  async copyProgram(memberId) {
    await api.copyProgram(memberId);
    await get().load();
  },

  async refreshBoot() {
    set({ boot: await api.bootstrap() });
  },
}));

/** Progression tips at the end of a session: what the sets just done earn for next time. */
export function progressionHints(workout: Workout, exercises: Exercise[], run: RunState): string[] {
  const hints: string[] = [];
  for (const item of workout.items) {
    const ex = exercises.find((e) => e.id === item.exerciseId);
    if (!ex) continue;
    const sets = run.log.filter((s) => s.exerciseId === item.exerciseId);
    const advice = adviceFor(ex, { setCount: item.sets, targetMin: item.targetMin, targetMax: item.targetMax }, { sets });
    if (!advice) continue;
    if (advice.kind === 'raise') hints.push(`${ex.name} : haut de la fourchette sur toutes les séries, augmente la charge au prochain palier.`);
    else if (advice.kind === 'load') hints.push(advice.from > 0 ? `${ex.name} : objectif atteint avec ${fmtWeight(advice.from)}, monte le lest la prochaine fois.` : `${ex.name} : ${advice.best} répétitions au poids du corps, ajoute du lest la prochaine fois.`);
    else if (advice.kind === 'beyond') hints.push(`${ex.name} : haut de la fourchette sur toutes les séries, tente une répétition de plus la prochaine fois.`);
    else hints.push(`${ex.name} : objectif tenu sur toutes les séries, vise ${advice.seconds} s la prochaine fois.`);
  }
  return hints;
}

export const selectWorkout = (s: State, id: number | null | undefined) => (id == null ? undefined : s.boot?.workouts.find((w) => w.id === id));
export const selectExercise = (s: State, id: number | null | undefined) => (id == null ? undefined : s.boot?.exercises.find((e) => e.id === id));
