// What both providers share: how a call is described, and the one error they raise.

/** Why the member's AI service gave no usable answer. */
export type AiError = 'no_key' | 'unreadable_key' | 'bad_key' | 'bad_model' | 'quota' | 'refused' | 'unreachable' | 'blocked' | 'invalid_answer';

/** The message never carries the key or the service's own words: only the code. */
export class AiFailure extends Error {
  code: AiError;
  constructor(code: AiError) {
    super(code);
    this.name = 'AiFailure';
    this.code = code;
  }
}

/** What to ask: the instructions, the member's data, and the JSON schema of the answer (`additionalProperties: false`, every property required, at every level). */
export type Task = { system: string; user: string; schema: object };

/** One member's request with their own key. Resolves with the raw JSON answer (checked by the caller), or rejects with an `AiFailure`. */
export type Provider = (call: { apiKey: string; baseUrl: string | null; model: string | null; task: Task }) => Promise<unknown>;

export const ANTHROPIC_DEFAULTS = { baseUrl: 'https://api.anthropic.com', model: 'claude-opus-5-5' };
/** One request's deadline. */
export const AI_TIMEOUT_MS = 60_000;
/** Largest answer read from the service. */
export const AI_MAX_BYTES = 1024 * 1024;
