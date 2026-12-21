import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../api';
import { useStore } from '../store';
import { AI_DEFAULT_MODEL, addressChanged, ADDRESS_NEEDS_KEY, switchProvider, formFromSaved, formProblem, keyPlaceholder, requestBody, type AiForm, type AiProvider, type AiSettings } from '../ai';
import { Confirm } from '../components/ui';
import { AiReviewSettings } from '../components/AiReviewSettings';

const message = (e: unknown) => (e instanceof Error ? e.message : 'erreur');

const PROVIDERS: { id: AiProvider; label: string }[] = [
  { id: 'anthropic', label: 'Claude (Anthropic)' },
  { id: 'openai', label: 'Autre service (compatible OpenAI)' },
];

/** Settings: the member's own AI service key (coach). Nothing but an explanation when the server has no SECRET_KEY. */
export function AiSection() {
  const enabled = useStore((s) => s.boot!.ai !== null);
  const { setAiConfigured, notify } = useStore();
  // undefined: loading
  const [saved, setSaved] = useState<AiSettings | null | undefined>(undefined);
  const [form, setForm] = useState<AiForm>(formFromSaved(null));
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  // the loading error stays on screen (with a retry) instead of a toast and an empty section
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    setLoadError(null);
    api
      .aiSettings()
      .then((s) => {
        if (!alive) return;
        setSaved(s);
        setForm(formFromSaved(s));
      })
      .catch((e: unknown) => alive && setLoadError(message(e)));
    return () => {
      alive = false;
    };
  }, [enabled, attempt]);

  if (!enabled) {
    return (
      <section className="surface-block ai">
        <h3>IA</h3>
        <p className="muted">Le coach IA est désactivé sur ce serveur (il faut définir SECRET_KEY).</p>
      </section>
    );
  }
  if (saved === undefined) {
    if (!loadError) return null;
    return (
      <section className="surface-block ai">
        <h3>IA</h3>
        <p className="garmin-problem" role="alert">Impossible de charger les réglages de l’IA : {loadError}</p>
        <div className="welcome-actions">
          <button type="button" className="btn" onClick={() => setAttempt((n) => n + 1)}>
            Réessayer
          </button>
        </div>
      </section>
    );
  }

  const set = (patch: Partial<AiForm>) => {
    setFailure(null);
    setForm((f) => ({ ...f, ...patch }));
  };
  const other = form.provider === 'openai';
  const needsKey = addressChanged(form, saved) && !form.key.trim();

  const onSave = async (e: FormEvent) => {
    e.preventDefault();
    const problem = formProblem(form, saved);
    if (problem) {
      setFailure(problem);
      return;
    }
    setBusy(true);
    setFailure(null);
    try {
      const next = await api.saveAiSettings(requestBody(form, saved));
      setSaved(next);
      setForm(formFromSaved(next));
      setAiConfigured(true);
      notify('Clé enregistrée.');
    } catch (err) {
      setFailure(message(err));
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async () => {
    setFailure(null);
    try {
      await api.deleteAiSettings();
      setSaved(null);
      setForm(formFromSaved(null));
      setAiConfigured(false);
      notify('Clé supprimée.');
    } catch (err) {
      setFailure(message(err));
    }
  };

  return (
    <section className="surface-block ai">
      <h3>IA</h3>
      <p className="muted">
        Ta clé est chiffrée. On n’envoie que tes données d’entraînement : ni ton nom, ni rien sur les autres membres.
      </p>

      <form className="garmin-form ai-form" onSubmit={(e) => void onSave(e)}>
        <div className="group">
          <span id="ai-provider">Service</span>
          <div className="seg ai-seg" role="group" aria-labelledby="ai-provider">
            {PROVIDERS.map((p) => (
              <button key={p.id} type="button" aria-pressed={form.provider === p.id} onClick={() => form.provider !== p.id && set(switchProvider(form, p.id, saved))}>
                {p.label}
              </button>
            ))}
          </div>
        </div>
        <label>
          <span>{needsKey ? 'Clé (à coller de nouveau)' : 'Clé'}</span>
          <input
            className="field"
            type="password"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            maxLength={300}
            placeholder={keyPlaceholder(needsKey ? null : saved, form.provider)}
            value={form.key}
            aria-required={needsKey || undefined}
            aria-invalid={needsKey || undefined}
            onChange={(e) => set({ key: e.target.value })}
          />
        </label>
        {needsKey && !failure && <p className="muted ai-hint">{ADDRESS_NEEDS_KEY}</p>}
        {other && (
          <label>
            <span>Adresse du service</span>
            <input className="field" type="url" inputMode="url" autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={300} placeholder="https://api.example.com/v1" value={form.baseUrl} onChange={(e) => set({ baseUrl: e.target.value })} />
          </label>
        )}
        <label>
          <span>{other ? 'Modèle' : 'Modèle (facultatif)'}</span>
          <input
            className="field"
            type="text"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            maxLength={100}
            placeholder={other ? 'Nom du modèle' : AI_DEFAULT_MODEL}
            value={form.model}
            onChange={(e) => set({ model: e.target.value })}
          />
        </label>
        {failure && (
          <p className="garmin-problem" role="alert">
            {failure}
          </p>
        )}
        <div className="garmin-actions">
          <button type="submit" className="btn" disabled={busy}>
            {busy ? 'Enregistrement…' : 'Enregistrer'}
          </button>
          {saved && <Confirm label="Supprimer la clé" confirmLabel="Oui, supprimer" className="btn btn-quiet danger" onConfirm={() => void onDelete()} />}
        </div>
      </form>

      {saved && <AiReviewSettings />}
    </section>
  );
}
