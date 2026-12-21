import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, localDate } from '../api';
import { fmtShortDate } from '../format';
import type { McpToken } from '../types';
import { Confirm } from '../components/ui';

const message = (e: unknown) => (e instanceof Error ? e.message : 'erreur');

const fmtStamp = (ms: number) => {
  const d = fmtShortDate(localDate(new Date(ms)));
  return `${d.day} ${d.month}`;
};

/**
 * Settings → « Assistants (MCP) »: personal tokens for an assistant; the secret is shown once, right after its creation.
 * `onCount`: how many tokens exist, for the menu.
 */
export function McpSection({ onCount }: { onCount?: (count: number) => void }) {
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

  const count = tokens?.length;
  useEffect(() => {
    if (count !== undefined) onCount?.(count);
  }, [count]);

  if (!tokens) return null;

  return (
    <section className="surface-block mcp">
      <p className="mcp-url">
        <span className="muted">Adresse du serveur</span>
        <span className="num">{`${location.origin}/mcp`}</span>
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
