import { afterEach, describe, expect, test, vi } from 'vitest';
import { api } from './api';
import { useStore } from './store';

const report = { createdAt: 5, summary: 'ok', findings: [], suggestions: [] };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

afterEach(() => {
  vi.unstubAllGlobals();
  useStore.setState({ aiRun: { waiting: false, report: null, problem: null } });
});

describe('the analysis request of this tab', () => {
  test('a second one is not started while one is running, even after the screen is left and reopened', async () => {
    let release: (r: Response) => void = () => {};
    const fetchMock = vi.fn(() => new Promise<Response>((res) => { release = res; }));
    vi.stubGlobal('fetch', fetchMock);
    const first = useStore.getState().analyseAi();
    expect(useStore.getState().aiRun.waiting).toBe(true);
    useStore.getState().resetAiRun(); // the screen is reopened: the waiting state stays
    expect(useStore.getState().aiRun.waiting).toBe(true);
    await useStore.getState().analyseAi();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    release(json(200, report));
    await first;
    expect(useStore.getState().aiRun).toEqual({ waiting: false, report, problem: null });
    useStore.getState().resetAiRun(); // a later visit starts clean
    expect(useStore.getState().aiRun.report).toBeNull();
  });

  test('a failure is kept with its code, then a new request can start', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(502, { error: 'unreachable', message: 'Le service ne répond pas.' })));
    await useStore.getState().analyseAi();
    expect(useStore.getState().aiRun).toEqual({ waiting: false, report: null, problem: { text: 'Le service ne répond pas.', code: 'unreachable' } });
    vi.stubGlobal('fetch', vi.fn(async () => json(200, report)));
    await useStore.getState().analyseAi();
    expect(useStore.getState().aiRun.report).toEqual(report);
  });
});

describe('api.aiSuggestion', () => {
  test('sends the date of the report the card belongs to', async () => {
    const fetchMock = vi.fn(async () => json(200, { report }));
    vi.stubGlobal('fetch', fetchMock);
    await api.aiSuggestion(3, 'apply', 1234);
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect(calls[0][0]).toBe('/api/ai/analysis/suggestions/3');
    expect(JSON.parse(String(calls[0][1].body))).toEqual({ action: 'apply', createdAt: 1234 });
  });
});
