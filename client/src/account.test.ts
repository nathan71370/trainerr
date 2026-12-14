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
    expect(s.saveFailed).toBe(false);
    // the finish flow shows its own screen first, it does not leave the page
    expect(assign).not.toHaveBeenCalled();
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

// ---- a finished run whose save failed ----

type Kept = RunState & { unsaved?: boolean; finishedAt?: number; memberId?: number };
const kept = () => JSON.parse(storage.getItem(RUN_KEY) ?? 'null') as Kept | null;
let storage: ReturnType<typeof memoryStorage>;

/** fetch: bootstrap answers `boot`, the session POST answers `post()` (and is recorded in `sent`). */
function server(post: () => Promise<Response>) {
  const sent: { startedAt: number; finishedAt: number }[] = [];
  const fetch = vi.fn(async (path: string, init?: RequestInit) => {
    if (path.startsWith('/api/sessions') && init?.method === 'POST') {
      sent.push(JSON.parse(String(init.body)) as { startedAt: number; finishedAt: number });
      return post();
    }
    return reply(200, boot)();
  });
  vi.stubGlobal('fetch', fetch);
  return { sent, fetch };
}

describe('a failed save', () => {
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
  const networkDown = async (): Promise<Response> => {
    throw new TypeError('Failed to fetch');
  };

  beforeEach(() => {
    storage = memoryStorage();
    assign = vi.fn();
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('window', { setTimeout, clearTimeout, scrollTo: () => {}, location: { assign, pathname: '/', search: '', hash: '' } });
    vi.stubGlobal('location', { assign, pathname: '/', search: '', hash: '' });
    useStore.setState({ boot, run: null, summary: null, toast: null, error: null, signedOut: null, saveFailed: false, screen: { name: 'home' } });
  });

  test('a network failure keeps the run on the device, marked unsaved, and shows the failure', async () => {
    storage.setItem(RUN_KEY, JSON.stringify(doneRun));
    useStore.setState({ run: doneRun, screen: { name: 'run' } });
    server(networkDown);

    await useStore.getState().finish();

    const saved = kept();
    expect(saved).toMatchObject({ startedAt, phase: 'done', unsaved: true, memberId: 2, log: doneRun.log });
    expect(typeof saved!.finishedAt).toBe('number');
    const s = useStore.getState();
    expect(s.saveFailed).toBe(true);
    expect(s.signedOut).toBeNull();
    expect(s.summary).toBeNull();
    expect(s.run).not.toBeNull();
  });

  test('a server error (5xx) keeps the run marked unsaved too', async () => {
    storage.setItem(RUN_KEY, JSON.stringify(doneRun));
    useStore.setState({ run: doneRun, screen: { name: 'run' } });
    server(reply(502, { error: 'bad gateway' }));

    await useStore.getState().finish();

    expect(kept()).toMatchObject({ unsaved: true, phase: 'done' });
    expect(useStore.getState().saveFailed).toBe(true);
  });

  test('a reload reopens it on the end screen, and retrying sends the same start and end', async () => {
    storage.setItem(RUN_KEY, JSON.stringify(doneRun));
    useStore.setState({ run: doneRun, screen: { name: 'run' } });
    const first = server(networkDown);
    await useStore.getState().finish();
    const { finishedAt } = kept()!;

    // reload: the app starts again from the device, the network is still down
    useStore.setState({ boot: null, run: null, saveFailed: false, screen: { name: 'home' } });
    const second = server(networkDown);
    await useStore.getState().load();
    await vi.waitFor(() => expect(useStore.getState().saveFailed).toBe(true));
    expect(useStore.getState().run).toMatchObject({ startedAt, phase: 'done' });
    expect(useStore.getState().screen).toEqual({ name: 'run' });

    // "Réessayer" once the network is back
    const third = server(reply(201, { id: 1, xp: 20, profile: boot.profile }));
    await useStore.getState().finish();

    for (const sent of [first.sent, second.sent, third.sent]) expect(sent).toMatchObject([{ startedAt, finishedAt }]);
    const s = useStore.getState();
    expect(s.summary).not.toBeNull();
    expect(s.saveFailed).toBe(false);
    expect(storage.getItem(RUN_KEY)).toBeNull();
  });

  test('a successful save clears the kept run', async () => {
    storage.setItem(RUN_KEY, JSON.stringify(doneRun));
    useStore.setState({ run: doneRun, screen: { name: 'run' } });
    server(reply(201, { id: 1, xp: 20, profile: boot.profile }));

    await useStore.getState().finish();

    expect(storage.getItem(RUN_KEY)).toBeNull();
    expect(useStore.getState().summary).not.toBeNull();
  });
});

// ---- the run kept on the device belongs to a member ----

describe('the kept run and its member', () => {
  const startedAt = Date.now() - 5 * 60 * 1000;
  const running: RunState = { workoutId: 7, startedAt, stepIndex: 0, phase: 'work', restEndsAt: null, log: [] };

  beforeEach(() => {
    storage = memoryStorage();
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('window', { setTimeout, clearTimeout, scrollTo: () => {} });
    useStore.setState({ boot: null, run: null, summary: null, toast: null, error: null, signedOut: null, saveFailed: false, screen: { name: 'home' } });
  });

  test('a started run records the member', () => {
    useStore.setState({ boot });
    useStore.getState().startWorkout(7);
    expect(kept()).toMatchObject({ workoutId: 7, memberId: 2 });
  });

  test('another member’s run is neither resumed nor deleted', async () => {
    const theirs = { ...running, memberId: 5 };
    storage.setItem(RUN_KEY, JSON.stringify(theirs));
    vi.stubGlobal('fetch', vi.fn(reply(200, boot)));

    await useStore.getState().load();

    expect(useStore.getState().run).toBeNull();
    expect(useStore.getState().screen).toEqual({ name: 'home' });
    expect(kept()).toEqual(theirs);
  });

  test('another member’s unsaved finished run is not sent with this member’s sign-in', async () => {
    const theirs = { ...running, phase: 'done', unsaved: true, finishedAt: startedAt + 1000, memberId: 5, log: [{ exerciseId: 1, setIndex: 0, reps: 8, seconds: null, weight: null }] };
    storage.setItem(RUN_KEY, JSON.stringify(theirs));
    const { fetch } = server(reply(201, { id: 1, xp: 20, profile: boot.profile }));

    await useStore.getState().load();

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(kept()).toEqual(theirs);
  });

  test('a run kept before the member was recorded is the current member’s', async () => {
    storage.setItem(RUN_KEY, JSON.stringify(running));
    vi.stubGlobal('fetch', vi.fn(reply(200, boot)));

    await useStore.getState().load();

    expect(useStore.getState().run).toMatchObject({ workoutId: 7, startedAt });
    expect(useStore.getState().screen).toEqual({ name: 'run' });
  });
});

// ---- an expired sign-in anywhere else ----

describe('an expired sign-in on any other call', () => {
  let assign: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    assign = vi.fn();
    vi.stubGlobal('location', { assign, pathname: '/', search: '', hash: '#/settings' });
    vi.stubGlobal('fetch', vi.fn(reply(401, { error: 'signed_out', loginUrl: '/auth/login' })));
  });

  test.each([
    ['settings', () => api.setSettings({ restSeconds: 60 })],
    ['workout', () => api.updateWorkout(7, { name: 'X' })],
    ['Garmin', () => api.garminSync()],
    ['MCP token', () => api.createMcpToken('Claude')],
    ['programme copy', () => api.copyProgram(3)],
  ])('%s: goes to the sign-in page, which brings back here', async (_name, callIt) => {
    const err = await callIt().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(SignedOutError);
    expect(assign).toHaveBeenCalledTimes(1);
    expect(assign).toHaveBeenCalledWith('/auth/login?next=%2F%23%2Fsettings');
  });

  test('bootstrap and finish keep their own handling', async () => {
    await api.bootstrap().catch(() => {});
    await api.finishSession({ workoutId: 7, date: '2026-12-14', startedAt: 1, finishedAt: 2, sets: [] }).catch(() => {});
    expect(assign).not.toHaveBeenCalled();
  });
});
