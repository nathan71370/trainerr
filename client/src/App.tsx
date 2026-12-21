import { useEffect, useRef, type ReactNode } from 'react';
import { googleHealthReturn } from './googleHealth';
import { useStore } from './store';
import { Home } from './screens/Home';
import { Run, Summary } from './screens/Run';
import { History } from './screens/History';
import { Weekly } from './screens/Weekly';
import { Stats } from './screens/Stats';
import { Workouts, WorkoutEdit } from './screens/Workouts';
import { Exercises, ExerciseEdit } from './screens/Exercises';
import { AiProgram } from './screens/AiProgram';
import { AiAnalysis } from './screens/AiAnalysis';
import { Settings } from './screens/Settings';
import { Feed } from './screens/Feed';
import { MemberPage } from './screens/Member';
import { LevelBadge } from './components/ui';
import { resyncPush, reviewFromLocation, sessionFromLocation } from './push';

const TABS = [
  { key: 'home', label: 'Aujourd’hui' },
  { key: 'workouts', label: 'Séances' },
  { key: 'exercises', label: 'Exercices' },
  { key: 'stats', label: 'Stats' },
  { key: 'history', label: 'Historique' },
  { key: 'settings', label: 'Réglages' },
] as const;

/** Signed in: « Historique » becomes « Fil » (everyone's sessions, the members, one's own history), same place. */
const SOCIAL_TABS = TABS.map((t) => (t.key === 'history' ? { key: 'feed' as const, label: 'Fil' } : t));
type TabKey = (typeof TABS)[number]['key'] | 'feed';

// Menu drawings, 20 px, line only.
const ICONS: Record<TabKey, ReactNode> = {
  home: <><rect x="3" y="4" width="14" height="13" rx="2.5" /><path d="M3 8h14M7 2.5v3M13 2.5v3" /></>,
  workouts: <path d="M2.5 10h15M5 6v8M15 6v8M2.5 8v4M17.5 8v4" />,
  exercises: <><circle cx="10" cy="4" r="1.8" /><path d="M10 6.5v5.5M5 8.5h10M10 12l-3 5.5M10 12l3 5.5" /></>,
  stats: <path d="M3 17h14M5.5 17v-5M10 17V4M14.5 17V8.5" />,
  history: <><circle cx="10" cy="10" r="7.2" /><path d="M10 5.8V10l2.8 1.8" /></>,
  feed: <path d="M2 10.5h3.4l2.1-5.5 3.6 10 2.2-4.5H18" />,
  settings: <><path d="M3 6h14M3 14h14" /><circle cx="7.5" cy="6" r="2" fill="var(--paper)" /><circle cx="12.5" cy="14" r="2" fill="var(--paper)" /></>,
};
/**
 * A notification link (`?session=<id>`): opens that session at the top of the feed, signed-in mode only,
 * unless a session is under way (the run stays on screen). The parameter leaves the address bar.
 */
function openLink(search: string): void {
  const { boot, run, go } = useStore.getState();
  if (!boot || boot.authMode !== 'oidc') return;
  const id = sessionFromLocation(search);
  if (id !== null && !run) go({ name: 'feed', session: id });
  // `?review=1`: the automatic weekly review is ready
  else if (reviewFromLocation(search) && !run) go({ name: 'aiAnalysis' });
}
/** Back from Google's consent screen: the Settings screen, with what happened. Works with or without sign-in. */
function openGoogleHealthReturn(search: string): void {
  const said = googleHealthReturn(search);
  if (!said) return;
  const { run, go, notify } = useStore.getState();
  if (!run) go({ name: 'settings' });
  notify(said.text, said.error);
  // once the screen is drawn and its status loaded
  window.setTimeout(() => document.getElementById('google-health')?.scrollIntoView({ block: 'start' }), 600);
}
function cleanAddress(): void {
  const params = new URLSearchParams(location.search);
  if (!['session', 'review', 'settings', 'gh'].some((k) => params.has(k))) return;
  for (const k of ['session', 'review', 'settings', 'gh']) params.delete(k);
  const rest = params.toString();
  history.replaceState(history.state, '', `${location.pathname}${rest ? `?${rest}` : ''}${location.hash}`);
}

const Icon = ({ name }: { name: keyof typeof ICONS }) => (
  <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {ICONS[name]}
  </svg>
);

export default function App() {
  const { boot, error, screen, run, summary, toast, load, go } = useStore();

  useEffect(() => {
    void load();
  }, [load]);

  // Once signed in: the link the app was opened with, then the device's push subscription sent again for this member.
  const linked = useRef(false);
  useEffect(() => {
    if (!boot || linked.current) return;
    linked.current = true;
    openGoogleHealthReturn(location.search);
    if (boot.authMode !== 'oidc') {
      cleanAddress();
      return;
    }
    openLink(location.search);
    cleanAddress();
    if (boot.push) void resyncPush(boot.push.publicKey);
  }, [boot]);

  // A notification tapped while the app is open: the service worker focuses it and says where to go.
  useEffect(() => {
    const sw = 'serviceWorker' in navigator ? navigator.serviceWorker : null;
    if (!sw) return;
    const onMessage = (e: MessageEvent) => {
      const data = e.data as { type?: unknown; url?: unknown } | null;
      if (!data || data.type !== 'open' || typeof data.url !== 'string') return;
      const url = new URL(data.url, location.origin);
      if (url.origin === location.origin) openLink(url.search);
    };
    sw.addEventListener('message', onMessage);
    return () => sw.removeEventListener('message', onMessage);
  }, []);

  // The page itself no longer scrolls (the Inkrr shell does): back to the top on each change of screen.
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    if (main.current) main.current.scrollTop = 0;
  }, [screen]);

  if (summary) return <Summary summary={summary} />;
  if (run && screen.name === 'run') return <Run />;

  if (!boot) {
    return (
      <div className="loading">
        {error ? (
          <div className="empty">
            <p>Impossible de charger les données.</p>
            <p className="muted">{error}</p>
            <button className="btn btn-quiet" onClick={() => void load()}>
              Réessayer
            </button>
          </div>
        ) : (
          <span className="wordmark">Trainerr</span>
        )}
      </div>
    );
  }

  const social = boot.authMode === 'oidc';
  const tabs: readonly { key: TabKey; label: string }[] = social ? SOCIAL_TABS : TABS;
  const current =
    screen.name === 'workout' || screen.name === 'aiProgram'
      ? 'workouts'
      : screen.name === 'exercise'
        ? 'exercises'
        : screen.name === 'weekly' || screen.name === 'aiAnalysis'
          ? 'stats'
          : screen.name === 'member' || (social && screen.name === 'history')
            ? 'feed'
            : screen.name === 'feed' && !social
              ? 'history'
              : screen.name;

  return (
    <div className="shell">
      <nav className="nav" aria-label="Sections">
        <a
          className="wordmark"
          href="/"
          aria-label="Aujourd’hui"
          onClick={(e) => {
            e.preventDefault();
            go({ name: 'home' });
          }}
        >
          Trainerr
        </a>
        <ul>
          {tabs.map((t) => (
            <li key={t.key}>
              <a
                href="/"
                aria-current={current === t.key ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  go({ name: t.key });
                }}
              >
                <Icon name={t.key} />
                <span>{t.label}</span>
              </a>
            </li>
          ))}
        </ul>
        <LevelBadge profile={boot.profile} className="nav-level" />
      </nav>
      <main className="main" ref={main}>
        <div className="screen">
          {screen.name === 'home' && <Home />}
          {/* signed in, the history is the « Moi » segment of the Fil; alone, there is no feed */}
          {screen.name === 'history' && (social ? <Feed tab="mine" /> : <History />)}
          {screen.name === 'feed' && (social ? <Feed tab={screen.tab} session={screen.session} /> : <History />)}
          {screen.name === 'member' && (social ? <MemberPage id={screen.id} tab={screen.tab} /> : <History />)}
          {screen.name === 'stats' && <Stats />}
          {screen.name === 'weekly' && <Weekly />}
          {screen.name === 'workouts' && <Workouts />}
          {screen.name === 'workout' && <WorkoutEdit id={screen.id} />}
          {screen.name === 'aiProgram' && <AiProgram />}
          {screen.name === 'aiAnalysis' && <AiAnalysis />}
          {screen.name === 'exercise' && <ExerciseEdit id={screen.id} />}
          {screen.name === 'exercises' && <Exercises />}
          {screen.name === 'settings' && <Settings />}
        </div>
      </main>
      {toast && (
        <div className={`toast${toast.error ? ' err' : ''}`} role="status">
          {toast.text}
        </div>
      )}
    </div>
  );
}
