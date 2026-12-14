import type { KeyBox } from './keyBox.ts';
import type { SafeFetch } from './safeFetch.ts';

export type AiProvider = 'anthropic' | 'openai';

/** What a member sees of their settings: never the key, only its last four characters. */
export type AiSettingsView = { provider: AiProvider; keyLast4: string; baseUrl: string | null; model: string | null };

/** Placeholders, fleshed out by the provider task (the Anthropic SDK client factory and the per-provider call). */
export type AnthropicFactory = (opts: { apiKey: string; baseUrl: string; fetch: SafeFetch }) => unknown;
export type Provider = (input: { apiKey: string; baseUrl: string | null; model: string | null; prompt: string }) => Promise<unknown>;

export type AiOptions = {
  box: KeyBox;
  fetch: SafeFetch;
  anthropic?: AnthropicFactory;
  providers?: Partial<Record<AiProvider, Provider>>;
};
