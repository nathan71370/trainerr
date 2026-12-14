import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { loginHref, ofName, SignedOutError } from './account';
import { api, ApiError } from './api';
import { useStore } from './store';
import type { Bootstrap, Workout } from './types';
import type { RunState } from './runner';

const reply = (status: number, body: unknown) => async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('loginHref', () => {
  test('sends back to the current page after sign-in', () => {
    expect(loginHref('/auth/login', '/#/run')).toBe('/auth/login?next=%2F%23%2Frun');
  });
});

describe('ofName', () => {
  test('elides "de" before a vowel', () => {
    expect(ofName('Ada')).toBe('d’');
    expect(ofName('Émile')).toBe('d’');
    expect(ofName('Bob')).toBe('de ');
  });
});

describe('call', () => {
  test('a signed-out answer rejects with SignedOutError carrying the login URL', async () => {
    vi.stubGlobal('fetch', vi.fn(reply(401, { error: 'signed_out', loginUrl: '/auth/login' })));
    const err = await api.bootstrap().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(SignedOutError);
    expect((err as SignedOutError).loginUrl).toBe('/auth/login');
  });

  test('another 401 stays an ordinary ApiError', async () => {
    vi.stubGlobal('fetch', vi.fn(reply(401, { error: 'jeton invalide' })));
    const err = await api.bootstrap().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).not.toBeInstanceOf(SignedOutError);
    expect((err as ApiError).status).toBe(401);
  });
});

// ---- finishing a run while signed out ----

const RUN_KEY = 'trainerr.run';
const workout: Workout = {
  id: 7,
  name: 'Séance B',
  subtitle: '',
  warmup: '',
  items: [{ id: 10, exerciseId: 1, position: 0, sets: 1, targetMin: null, targetMax: null, weight: null }],
};
const boot: Bootstrap = {
  authMode: 'oidc',
  me: { id: 2, name: 'Membre', isAdmin: false },
  settings: { restSeconds: 90 },
  exercises: [{ id: 1, name: 'Dips', muscles: '', mode: 'reps', weighted: false, unilateral: false, notes: '', media: null, anim: null, builtin: true }],
  workouts: [workout],
  schedule: [null, null, null, null, null, null, null],
  today: { date: '2026-12-14', weekday: 0, workoutId: null, sessionId: null },
  profile: { totalXp: 0, level: 1, levelXp: 0, levelNeeded: 100, sessions: 0 },
  recentSessions: [],
  lastPerformance: {},
};

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

describe('finishing a run', () => {
  let storage: ReturnType<typeof memoryStorage>;
  let assign: ReturnType<typeof vi.fn>;
  const startedAt = Date.now() - 20 * 60 * 1000;
  const doneRun: RunState = {
    workoutId: 7,
    startedAt,
    stepIndex: 0,
    phase: 'done',
    restEndsAt: null,
    log: [{ exerciseId: 1, setIndex: 0, reps: 10, seconds: null, weight: null, doneAt: startedAt + 60_000 }],
  };

  beforeEach(() => {
    storage = memoryStorage();
    assign = vi.fn();
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('window', { setTimeout, clearTimeout, scrollTo: () => {}, location: { assign, pathname: '/', search: '', hash: '' } });
    vi.stubGlobal('location', { assign, pathname: '/', search: '', hash: '' });
    useStore.setState({ boot, run: null, summary: null, toast: null, error: null, signedOut: null, screen: { name: 'home' } });
  });

  test('a signed-out answer keeps the saved run', async () => {
    storage.setItem(RUN_KEY, JSON.stringify(doneRun));
    useStore.setState({ run: doneRun, screen: { name: 'run' } });
    vi.stubGlobal('fetch', vi.fn(reply(401, { error: 'signed_out', loginUrl: '/auth/login' })));

    await useStore.getState().finish();

    const saved = JSON.parse(storage.getItem(RUN_KEY) ?? 'null') as RunState | null;
    expect(saved).not.toBeNull();
    expect(saved!.startedAt).toBe(startedAt);
    expect(saved!.log).toEqual(doneRun.log);
    expect(saved!.phase).toBe('done');
    const s = useStore.getState();
    expect(s.signedOut).toBe('/auth/login');
    expect(s.summary).toBeNull();
    // not reported as an ordinary failure
    expect(s.toast).toBeNull();
  });

  test('after sign-in, the kept run is sent again with the same start', async () => {
    const finishedAt = startedAt + 30 * 60 * 1000;
    storage.setItem(RUN_KEY, JSON.stringify({ ...doneRun, unsaved: true, finishedAt }));
    useStore.setState({ boot: null, run: null });
    const sent: { startedAt: number; finishedAt: number }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string, init?: RequestInit) => {
        if (path.startsWith('/api/sessions') && init?.method === 'POST') {
          sent.push(JSON.parse(String(init.body)) as { startedAt: number; finishedAt: number });
          return reply(201, { id: 1, xp: 20, profile: boot.profile })();
        }
        return reply(200, boot)();
      }),
    );

    await useStore.getState().load();
    await vi.waitFor(() => expect(useStore.getState().summary).not.toBeNull());

    expect(sent).toMatchObject([{ startedAt, finishedAt }]);
    expect(storage.getItem(RUN_KEY)).toBeNull();
  });

  test('a finished run kept without the sign-in mark is not resumed (unchanged behaviour)', async () => {
    storage.setItem(RUN_KEY, JSON.stringify(doneRun));
    useStore.setState({ boot: null, run: null });
    const fetch = vi.fn(reply(200, boot));
    vi.stubGlobal('fetch', fetch);

    await useStore.getState().load();

    expect(useStore.getState().run).toBeNull();
    expect(storage.getItem(RUN_KEY)).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test('a signed-out bootstrap goes to the sign-in page and comes back here', async () => {
    useStore.setState({ boot: null });
    vi.stubGlobal('fetch', vi.fn(reply(401, { error: 'signed_out', loginUrl: '/auth/login' })));

    await useStore.getState().load();

    expect(assign).toHaveBeenCalledWith('/auth/login?next=%2F');
    expect(useStore.getState().error).toBeNull();
  });
});
