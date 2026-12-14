import type { KeyBox } from './keyBox.ts';
import type { AnthropicClientFactory } from './anthropic.ts';
import type { Provider } from './provider.ts';
import type { SafeFetch } from './safeFetch.ts';

export type AiProvider = 'anthropic' | 'openai';

/** What a member sees of their settings: never the key, only its last four characters. */
export type AiSettingsView = { provider: AiProvider; keyLast4: string; baseUrl: string | null; model: string | null };

export type { Provider } from './provider.ts';

export type AiOptions = {
  box: KeyBox;
  fetch: SafeFetch;
  /** tests: replaces the SDK client */
  anthropic?: AnthropicClientFactory;
  /** tests: replaces a provider outright */
  providers?: Partial<Record<AiProvider, Provider>>;
};
