import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Select } from '@azrodorza/inkrr/react';
import { api } from '../api';
import { useStore } from '../store';
import type { AiSettings, ReviewSettings } from '../ai';
import { WEEKDAYS, type GarminStatus, type GoogleHealthStatus, type RenphoStatus } from '../types';
import { menuPages, restSummary, settingsMenu, type MenuRow, type SettingsPage } from '../settingsMenu';
import { GarminSection } from './GarminSection';
import { GoogleHealthSection } from './GoogleHealthSection';
import { RenphoSection } from './RenphoSection';
import { McpSection } from './McpSection';
import { AiSection } from './AiSection';
import { Top } from '../components/ui';
import { EquipmentChoice } from '../components/EquipmentChoice';
import { GearEditor } from '../components/GearEditor';
import { AiReviewSettings } from '../components/AiReviewSettings';
import { NotificationSettings } from '../components/NotificationSettings';
import { AccountLink } from '../components/AccountLink';
import { detachPush, isPushOn, pushSupport } from '../push';

const REST_CHOICES = [60, 90, 120, 150, 180];

/** From this width the menu and the page it opens sit side by side (same value as in index.css). */
const WIDE = '(min-width: 900px)';

/** Title of each page and, where one is needed, its single line of help. */
const PAGES: Record<SettingsPage, { title: string; help?: string }> = {
  schedule: { title: 'Programme de la semaine' },
  rest: { title: 'Repos entre les séries', help: 'Quand l’exercice n’a pas son propre repos, réglé dans sa séance.' },
  equipment: { title: 'Matériel', help: 'Les listes d’exercices montrent d’abord ce que tu peux faire avec. Tes séances ne changent pas.' },
  gear: { title: 'Barres et disques', help: 'Le poids de tes barres à vide et tes disques : pendant le repos, tu sauras lesquels mettre de chaque côté.' },
  ai: { title: 'Service d’IA', help: 'Ta clé est chiffrée. Seules tes données d’entraînement partent : ni ton nom, ni rien sur les autres membres.' },
  review: { title: 'Bilan de la semaine', help: 'Le coach relit ta semaine et propose des changements. Rien ne change sans ton accord.' },
  'google-health': { title: 'Google Health', help: 'Ton poids arrive tout seul depuis ton compte Google. Trainerr ne lit que tes pesées, et toi seul les vois.' },
  renpho: { title: 'Balance Renpho', help: 'Poids et composition corporelle arrivent depuis ta balance. Toi seul les vois : jamais dans le fil ni chez les autres membres.' },
  garmin: { title: 'Garmin Connect', help: 'Chaque séance arrive dans Garmin Connect, série par série.' },
  mcp: { title: 'Assistants (MCP)', help: 'Un jeton permet à un assistant de lire tes séances et ton programme.' },
  name: { title: 'Nom affiché', help: 'Tel que les autres membres le voient.' },
  notifications: { title: 'Notifications' },
};

/** What the menu shows and that is only known once asked: see `MenuInput` for undefined and null. */
interface Remote {
  aiSaved?: AiSettings | null;
  review?: ReviewSettings;
  googleHealth?: GoogleHealthStatus | null;
  renpho?: RenphoStatus | null;
  garmin?: GarminStatus | null;
  mcpTokens?: number | null;
  pushOn?: boolean;
}

function useWide(): boolean {
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches);
  useEffect(() => {
    const query = window.matchMedia(WIDE);
    const onChange = () => setWide(query.matches);
    onChange();
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return wide;
}

/**
 * Settings: a short menu, one page per subject. On a phone the menu and its pages follow each other
 * (« ‹ Réglages » to come back); on a wide screen they sit side by side, the first page open.
 */
export function Settings({ page }: { page?: SettingsPage }) {
  const boot = useStore((s) => s.boot)!;
  const go = useStore((s) => s.go);
  const wide = useWide();
  const [remote, setRemote] = useState<Remote>({});
  const tell = useCallback((patch: Partial<Remote>) => setRemote((r) => ({ ...r, ...patch })), []);

  const aiEnabled = boot.ai !== null;
  const hasKey = remote.aiSaved !== undefined ? remote.aiSaved !== null : boot.ai?.configured === true;
  const canPush = boot.authMode === 'oidc' && boot.push !== null;

  // the state of each row that the app does not already hold; the pages keep it up to date afterwards
  useEffect(() => {
    let alive = true;
    const put = (patch: Partial<Remote>) => alive && tell(patch);
    api.googleHealth().then((googleHealth) => put({ googleHealth })).catch(() => put({ googleHealth: null }));
    api.renpho().then((renpho) => put({ renpho })).catch(() => put({ renpho: null }));
    api.garmin().then((garmin) => put({ garmin })).catch(() => put({ garmin: null }));
    api.mcpTokens().then((t) => put({ mcpTokens: t.length })).catch(() => put({ mcpTokens: null }));
    if (aiEnabled) api.aiSettings().then((aiSaved) => put({ aiSaved })).catch(() => {});
    if (canPush) {
      if (pushSupport() === 'ok') void isPushOn().then((pushOn) => put({ pushOn }));
      else put({ pushOn: false });
    }
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (!hasKey) return;
    let alive = true;
    api.aiReview().then((s) => alive && tell({ review: s.settings })).catch(() => {});
    return () => {
      alive = false;
    };
  }, [hasKey]);

  const groups = settingsMenu({
    authMode: boot.authMode,
    name: boot.me.name,
    accountHref: boot.accountHref,
    schedule: boot.schedule,
    restSeconds: boot.settings.restSeconds,
    equipment: boot.settings.equipment,
    gear: boot.settings.gear,
    ai: boot.ai,
    aiSaved: remote.aiSaved,
    review: remote.review,
    googleHealth: remote.googleHealth,
    renpho: remote.renpho,
    garmin: remote.garmin,
    mcpTokens: remote.mcpTokens,
    push: canPush,
    pushOn: remote.pushOn,
  });
  const pages = menuPages(groups);
  // a page that does not exist in this mode (or not any more) gives the menu back
  const current = page && pages.includes(page) ? page : wide ? pages[0] : undefined;
  const showMenu = wide || !current;

  return (
    <>
      {!wide && current && (
        <button type="button" className="back-link" onClick={() => go({ name: 'settings' })}>
          ‹ Réglages
        </button>
      )}
      {/* member-top: a long page title wraps instead of pushing the theme button to its own row */}
      <Top className={!wide && current ? 'member-top' : undefined} title={!wide && current ? PAGES[current].title : 'Réglages'} />
      <div className={`settings-layout${wide ? ' settings-wide' : ''}`}>
        {showMenu && (
          <nav className="settings-menu" aria-label="Réglages">
            {groups.map((g) => (
              <section key={g.title}>
                <h2 className="settings-group">{g.title}</h2>
                <ul className="settings-rows">
                  {g.rows.map((row) =>
                    row.kind === 'page' ? (
                      <li key={row.page}>
                        <Row row={row} current={wide ? current : undefined} />
                      </li>
                    ) : null,
                  )}
                  {/* the account page and the way out share one row: the menu stays short on a phone */}
                  {g.rows.some((row) => row.kind !== 'page') && (
                    <li className="settings-split">
                      {g.rows.map((row) => (row.kind === 'page' ? null : <Row key={row.kind} row={row} current={undefined} />))}
                    </li>
                  )}
                </ul>
              </section>
            ))}
          </nav>
        )}
        {current && (
          <div className="settings-page" key={current}>
            {wide && <h2 className="settings-title">{PAGES[current].title}</h2>}
            {PAGES[current].help && <p className="muted settings-help">{PAGES[current].help}</p>}
            <Page page={current} tell={tell} />
          </div>
        )}
      </div>
    </>
  );
}

const RowText = ({ label, state }: { label: string; state?: string }) => (
  <span className="settings-row-text">
    <b>{label}</b>
    {state !== undefined && <small>{state || ' '}</small>}
  </span>
);
const Chevron = () => (
  <i className="settings-row-go" aria-hidden="true">
    ›
  </i>
);

function Row({ row, current }: { row: MenuRow; current: SettingsPage | undefined }) {
  const go = useStore((s) => s.go);
  if (row.kind === 'logout') return <LogoutRow label={row.label} />;
  if (row.kind === 'account') {
    return (
      <AccountLink href={row.href} className="settings-row">
        <RowText label={row.label} />
        <Chevron />
      </AccountLink>
    );
  }
  return (
    <button type="button" className="settings-row" disabled={row.disabled} aria-current={current === row.page ? 'page' : undefined} onClick={() => go({ name: 'settings', page: row.page })}>
      <RowText label={row.label} state={row.state} />
      {!row.disabled && <Chevron />}
    </button>
  );
}

function Page({ page, tell }: { page: SettingsPage; tell: (patch: Partial<Remote>) => void }) {
  const push = useStore((s) => s.boot!.push);
  const block = (children: ReactNode) => <section className="surface-block">{children}</section>;
  switch (page) {
    case 'schedule':
      return block(<ScheduleEditor />);
    case 'rest':
      return block(<RestChoice />);
    case 'equipment':
      return block(<EquipmentChoice />);
    case 'gear':
      return block(<GearEditor />);
    case 'ai':
      return <AiSection onSaved={(aiSaved) => tell({ aiSaved })} />;
    case 'review':
      return <AiReviewSettings onSettings={(review) => tell({ review })} />;
    case 'google-health':
      return <GoogleHealthSection onStatus={(googleHealth) => tell({ googleHealth })} />;
    case 'renpho':
      return <RenphoSection onStatus={(renpho) => tell({ renpho })} />;
    case 'garmin':
      return <GarminSection onStatus={(garmin) => tell({ garmin })} />;
    case 'mcp':
      return <McpSection onCount={(mcpTokens) => tell({ mcpTokens })} />;
    case 'name':
      return block(<NameForm />);
    case 'notifications':
      return push ? <NotificationSettings publicKey={push.publicKey} onDevice={(pushOn) => tell({ pushOn })} /> : null;
  }
}

const message = (e: unknown) => (e instanceof Error ? e.message : 'erreur');

function ScheduleEditor() {
  const { schedule, workouts } = useStore((s) => s.boot)!;
  const { setSchedule, notify } = useStore();
  const onDay = (i: number, value: string) => {
    const days = [...schedule];
    days[i] = value === '' ? null : Number(value);
    void setSchedule(days).catch((e) => notify(message(e), true));
  };
  return (
    <div className="sched">
      {WEEKDAYS.map((d, i) => (
        <label key={d} className="day">
          <span>{d}</span>
          <Select
            value={String(schedule[i] ?? '')}
            onChange={(v) => onDay(i, v)}
            options={[{ value: '', label: 'Repos' }, ...workouts.map((w) => ({ value: String(w.id), label: w.subtitle ? `${w.name} — ${w.subtitle}` : w.name }))]}
          />
        </label>
      ))}
    </div>
  );
}

function RestChoice() {
  const restSeconds = useStore((s) => s.boot!.settings.restSeconds);
  const setRest = useStore((s) => s.setRest);
  return (
    <div className="rest-choices">
      {REST_CHOICES.map((s) => (
        <button key={s} type="button" aria-pressed={restSeconds === s} aria-label={restSummary(s)} onClick={() => void setRest(s)}>
          {s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`}
        </button>
      ))}
    </div>
  );
}

/** Signed in: the name the others see. */
function NameForm() {
  const me = useStore((s) => s.boot!.me);
  const { saveName, notify } = useStore();
  const [name, setName] = useState(me.name);
  const [busy, setBusy] = useState(false);

  const onSave = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await saveName(name.trim());
      notify('Nom enregistré.');
    } catch (err) {
      notify(message(err), true);
    } finally {
      setBusy(false);
    }
  };

  const changed = name.trim() !== '' && name.trim() !== me.name;
  return (
    <form className="garmin-form" onSubmit={(e) => void onSave(e)}>
      <label>
        <span>Ton nom</span>
        <input className="field" type="text" maxLength={40} autoComplete="nickname" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="garmin-actions">
        <button type="submit" className="btn" disabled={busy || !changed}>
          {busy ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </div>
    </form>
  );
}

/** Signed in: signing out, as the last row of the menu. */
function LogoutRow({ label }: { label: string }) {
  const leaving = useRef(false);
  // back from the sign-out page through the history cache: the button works again
  useEffect(() => {
    const reset = () => {
      leaving.current = false;
    };
    window.addEventListener('pageshow', reset);
    return () => window.removeEventListener('pageshow', reset);
  }, []);

  /** This device stops receiving the member's notifications (2 s at most), then the form is sent for real, once. */
  const onLogout = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (leaving.current) return;
    leaving.current = true;
    const form = e.currentTarget;
    void detachPush().then(() => form.submit());
  };

  return (
    <form method="post" action="/auth/logout" onSubmit={onLogout}>
      <button type="submit" className="settings-row">
        <RowText label={label} />
      </button>
    </form>
  );
}
