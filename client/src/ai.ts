// The member's AI service settings: pure helpers shared by Settings and the programme builder / analysis screens.

export type AiProvider = 'anthropic' | 'openai';

/** What the server returns (never the key, only its last 4 characters). */
export interface AiSettings {
  provider: AiProvider;
  keyLast4: string;
  baseUrl: string | null;
  model: string | null;
}

/** The form as typed; empty strings for what is not filled in. */
export interface AiForm {
  provider: AiProvider;
  key: string;
  baseUrl: string;
  model: string;
}

/** Body of `PUT /api/ai/settings`: `key` is absent when the member did not type one. */
export interface AiSettingsBody {
  provider: AiProvider;
  key?: string;
  baseUrl: string | null;
  model: string | null;
}

export const AI_DEFAULT_MODEL = 'claude-opus-5-5';

export const formFromSaved = (s: AiSettings | null): AiForm => ({ provider: s?.provider ?? 'anthropic', key: '', baseUrl: s?.baseUrl ?? '', model: s?.model ?? '' });

export function requestBody(f: AiForm, _saved: AiSettings | null): AiSettingsBody {
  const key = f.key.trim();
  const other = f.provider === 'openai';
  return {
    provider: f.provider,
    ...(key ? { key } : {}),
    baseUrl: other ? f.baseUrl.trim() || null : null,
    model: f.model.trim() || null,
  };
}

const KEY_SHAPE = /^[\x21-\x7e]{20,300}$/;

/** The sentence to show before sending, or null when the form can be sent. The server checks again. */
export function formProblem(f: AiForm, saved: AiSettings | null): string | null {
  const key = f.key.trim();
  const keyNeeded = !saved || saved.provider !== f.provider;
  if (!key && keyNeeded) return 'Colle la clé de ton service d’IA.';
  if (key && !KEY_SHAPE.test(key)) return 'Colle la clé telle que ton service la donne (20 à 300 caractères, sans espace).';
  if (f.provider === 'openai') {
    const url = f.baseUrl.trim();
    if (!url) return 'Indique l’adresse du service.';
    if (!/^https:\/\/\S+$/.test(url)) return 'L’adresse du service doit commencer par https://.';
    if (!f.model.trim()) return 'Indique le nom du modèle.';
  }
  return null;
}

export const keyPlaceholder = (saved: AiSettings | null, provider: AiProvider): string =>
  saved && saved.provider === provider ? `Clé enregistrée, se termine par ·· ${saved.keyLast4}` : 'Colle ta clé';
