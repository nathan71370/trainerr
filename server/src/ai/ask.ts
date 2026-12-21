// One call to a member's AI service: their key opened for the request, the hourly limit, the provider that
// matches their stored settings, and the French answer when it goes wrong.
import type { Context } from 'hono';
import type { DatabaseSync } from 'node:sqlite';
import { anthropicProvider } from './anthropic.ts';
import { openAiProvider } from './openai.ts';
import { AiFailure, type AiError, type Provider, type Task } from './provider.ts';
import { rateLimit } from './rateLimit.ts';
import { storedKey } from './settings.ts';
import type { AiOptions, AiProvider } from './types.ts';

export { AiFailure } from './provider.ts';
export type { AiError, Provider, Task } from './provider.ts';

const REQUESTS_PER_HOUR = 30;
const HOUR_MS = 60 * 60_000;
/** Refused before reaching any service (a private address): the request is given back. Anything the service saw counts. */
const REFUNDED = new Set<AiError>(['blocked']);

/** The member already used their requests of the hour. */
export class AiLimit extends Error {
  constructor() {
    super('limit');
    this.name = 'AiLimit';
  }
}

/** Every reason a request can fail for: the service's, or the hourly limit. */
export type AiCode = AiError | 'limit';

const MESSAGES: Record<AiCode, string> = {
  no_key: 'Ajoute la clé de ton service d’IA dans Réglages → IA pour utiliser le coach.',
  unreadable_key: 'Ta clé enregistrée ne peut plus être lue (le secret du serveur a changé) : colle-la à nouveau dans Réglages → IA.',
  bad_key: 'Ton service d’IA refuse cette clé : vérifie-la, ou colles-en une nouvelle dans Réglages → IA.',
  bad_model: 'Le service a refusé ce modèle ou cette demande : vérifie le nom du modèle et l’adresse dans Réglages → IA.',
  quota: 'Ton service d’IA dit que le quota de cette clé est atteint : réessaie plus tard.',
  refused: 'Le modèle a refusé de répondre à cette demande : essaie autrement.',
  unreachable: 'Ton service d’IA n’a pas répondu (panne ou adresse erronée) : réessaie dans un moment.',
  blocked: 'Cette adresse de service est sur un réseau privé : l’administrateur de Trainerr doit l’autoriser (AI_ALLOWED_HOSTS).',
  invalid_answer: 'Le modèle a répondu dans un format inattendu : réessaie, ou choisis un autre modèle.',
  limit: 'Tu as atteint la limite de 30 demandes par heure : réessaie plus tard.',
};
/** The French sentence of a failure code (a code this version does not know reads as a service that did not answer). */
export const aiMessage = (code: string): string => (Object.prototype.hasOwnProperty.call(MESSAGES, code) ? MESSAGES[code as AiCode] : MESSAGES.unreachable);
/** The code of an `AiFailure` or `AiLimit`, null for anything else. */
export const aiCode = (err: unknown): AiCode | null => (err instanceof AiLimit ? 'limit' : err instanceof AiFailure ? err.code : null);
const STATUS: Record<AiCode, 409 | 429 | 502> = {
  no_key: 409, unreadable_key: 409, bad_key: 502, bad_model: 502, quota: 502, refused: 502, unreachable: 502, blocked: 502, invalid_answer: 502, limit: 429,
};

/** The JSON answer for an `AiFailure` or `AiLimit`; anything else is thrown again. */
export function aiError(c: Context, err: unknown): Response {
  const code = aiCode(err);
  if (!code) throw err;
  return c.json({ error: code, message: MESSAGES[code] }, STATUS[code]);
}

/**
 * The ask function of one app instance (its own hourly windows). It resolves with the provider's raw JSON answer,
 * or throws `AiFailure` / `AiLimit`; checking the answer is the caller's job.
 */
export function createAsk(o: { ai: AiOptions; db: DatabaseSync; now: () => number }) {
  const { ai, db, now } = o;
  const allowed = rateLimit(now, REQUESTS_PER_HOUR, HOUR_MS);
  const providers: Record<AiProvider, Provider> = {
    anthropic: ai.providers?.anthropic ?? anthropicProvider({ fetch: ai.fetch, client: ai.anthropic }),
    openai: ai.providers?.openai ?? openAiProvider({ fetch: ai.fetch }),
  };
  return async function ask(userId: number, task: Task): Promise<unknown> {
    const key = storedKey(db, ai.box, userId);
    if (key === 'none') throw new AiFailure('no_key');
    if (key === 'unreadable') throw new AiFailure('unreadable_key');
    if (!allowed(userId)) throw new AiLimit();
    try {
      return await providers[key.provider]({ apiKey: key.apiKey, baseUrl: key.baseUrl, model: key.model, task });
    } catch (err) {
      if (err instanceof AiFailure && REFUNDED.has(err.code)) allowed.refund(userId);
      throw err;
    }
  };
}
export type Ask = ReturnType<typeof createAsk>;
