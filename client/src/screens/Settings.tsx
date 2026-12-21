import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Select } from '@azrodorza/inkrr/react';
import { api, localDate } from '../api';
import { useStore } from '../store';
import { fmtShortDate } from '../format';
import { WEEKDAYS, type McpToken } from '../types';
import { GarminSection } from './GarminSection';
import { GoogleHealthSection } from './GoogleHealthSection';
import { Confirm, Top } from '../components/ui';
import { EquipmentChoice } from '../components/EquipmentChoice';
import { GearEditor } from '../components/GearEditor';
import { NotificationSettings } from '../components/NotificationSettings';
import { AccountLink } from '../components/AccountLink';
import { AiSection } from './AiSection';
import { detachPush } from '../push';

const REST_CHOICES = [60, 90, 120, 150, 180];

export function Settings() {
  const boot = useStore((s) => s.boot)!;
  const { setRest, setSchedule, notify } = useStore();
  const { settings, schedule, workouts } = boot;

  const onDay = (i: number, value: string) => {
    const days = [...schedule];
    days[i] = value === '' ? null : Number(value);
    void setSchedule(days).catch((e) => notify(e instanceof Error ? e.message : 'erreur', true));
  };

  return (
    <>
      <Top title="Réglages" />
      <div className="form settings">
        {boot.authMode === 'oidc' && <AccountSection />}

        <section className="surface-block">
          <h3>Repos entre chaque série, quand rien n’est précisé sur l’exercice</h3>
          <div className="rest-choices">
            {REST_CHOICES.map((s) => (
              <button key={s} type="button" aria-pressed={settings.restSeconds === s} onClick={() => void setRest(s)}>
                {s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`}
              </button>
            ))}
          </div>
          <p className="muted hint">
            1:30 est un bon défaut pour les mouvements avec charge ; tu peux prolonger de 30 s pendant la séance. Un exercice peut avoir son propre repos, réglé dans sa séance.
          </p>
        </section>

        <section className="surface-block">
          <h3>Programme de la semaine</h3>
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
        </section>

        <section className="surface-block">
          <h3>Matériel</h3>
          <EquipmentChoice />
          <p className="muted hint">Les listes d’exercices montrent d’abord ce que tu peux faire avec. Tes séances ne changent pas.</p>
          <GearEditor />
        </section>

        {boot.authMode === 'oidc' && boot.push && <NotificationSettings publicKey={boot.push.publicKey} />}

        <AiSection />

        <GarminSection />

        <GoogleHealthSection />

        <McpSection />
      </div>
    </>
  );
}

const message = (e: unknown) => (e instanceof Error ? e.message : 'erreur');

/** Settings, with sign-in only: the name the others see, and signing out. */
function AccountSection() {
  const me = useStore((s) => s.boot!.me);
  const accountHref = useStore((s) => s.boot!.accountHref);
  const { saveName, notify } = useStore();
  const [name, setName] = useState(me.name);
  const [busy, setBusy] = useState(false);
  const leaving = useRef(false);
  // back from the sign-out page through the history cache: the button works again
  useEffect(() => {
    const reset = () => { leaving.current = false; };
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
    <section className="surface-block account">
      <h3>Compte</h3>
      <form className="garmin-form" onSubmit={(e) => void onSave(e)}>
        <label>
          <span>Ton nom, tel que les autres membres le voient</span>
          <input className="field" type="text" maxLength={40} autoComplete="nickname" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="garmin-actions">
          <button type="submit" className="btn" disabled={busy || !changed}>
            {busy ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </div>
      </form>
      <form method="post" action="/auth/logout" className="account-logout" onSubmit={onLogout}>
        <AccountLink href={accountHref} />
        <button type="submit" className="btn btn-quiet btn-sm">
          Se déconnecter
        </button>
      </form>
    </section>
  );
}

const fmtStamp = (ms: number) => {
  const d = fmtShortDate(localDate(new Date(ms)));
  return `${d.day} ${d.month}`;
};

/** Settings: personal tokens for an assistant (MCP); the secret is shown once, right after its creation. */
function McpSection() {
  const [tokens, setTokens] = useState<McpToken[] | null>(null);
  const [label, setLabel] = useState('');
  const [created, setCreated] = useState<{ id: number; token: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const secret = useRef<HTMLTextAreaElement>(null);

  const refresh = () => api.mcpTokens().then(setTokens);
  useEffect(() => {
    let alive = true;
    api.mcpTokens().then((t) => alive && setTokens(t)).catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const onCreate = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFailure(null);
    try {
      setCreated(await api.createMcpToken(label.trim()));
      setCopied(false);
      setLabel('');
      await refresh();
    } catch (err) {
      setFailure(message(err));
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async (id: number) => {
    setFailure(null);
    try {
      await api.deleteMcpToken(id);
      if (created?.id === id) setCreated(null);
      await refresh();
    } catch (err) {
      setFailure(message(err));
    }
  };

  const onCopy = async () => {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.token);
      setCopied(true);
    } catch {
      // no clipboard API (plain http, old browser): select the text and copy it the old way
      const input = secret.current;
      if (!input) return;
      input.focus();
      input.select();
      setCopied(document.execCommand('copy'));
    }
  };

  if (!tokens) return null;

  return (
    <section className="surface-block mcp">
      <h3>MCP</h3>
      <p className="muted">Un jeton permet à un assistant de lire tes séances et ton programme.</p>
      <p className="muted mcp-url">
        Adresse du serveur : <span className="num">{`${location.origin}/mcp`}</span>
      </p>

      {created && (
        <div className="mcp-secret" role="status">
          <textarea ref={secret} className="textarea num mcp-token" rows={2} readOnly value={created.token} onFocus={(e) => e.target.select()} aria-label="Nouveau jeton" />
          <button type="button" className="btn" onClick={() => void onCopy()}>
            {copied ? 'Copié' : 'Copier'}
          </button>
          <p className="mcp-once">Ce jeton ne sera plus affiché.</p>
        </div>
      )}

      {tokens.length > 0 && (
        <ul className="mcp-tokens">
          {tokens.map((t) => (
            <li key={t.id}>
              <span>
                <b>{t.label}</b>
                <br />
                <span className="muted small num">
                  Créé le {fmtStamp(t.createdAt)} · {t.lastUsedAt ? `utilisé le ${fmtStamp(t.lastUsedAt)}` : 'jamais utilisé'}
                </span>
              </span>
              <Confirm label="Supprimer" confirmLabel="Oui, supprimer" className="btn btn-quiet btn-sm danger" onConfirm={() => void onDelete(t.id)} />
            </li>
          ))}
        </ul>
      )}

      <form className="garmin-form mcp-form" onSubmit={(e) => void onCreate(e)}>
        <label>
          <span>Nom du jeton</span>
          <input className="field" type="text" maxLength={40} placeholder="Par exemple : assistant" value={label} onChange={(e) => setLabel(e.target.value)} />
        </label>
        {failure && <p className="garmin-problem">{failure}</p>}
        <div className="garmin-actions">
          <button type="submit" className="btn" disabled={busy || label.trim() === ''}>
            {busy ? 'Création…' : 'Créer un jeton'}
          </button>
        </div>
      </form>
    </section>
  );
}
