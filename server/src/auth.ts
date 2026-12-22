// Who is making the request. AUTH_MODE=none (default): nobody signs in, everything belongs to the
// local member, as before accounts. AUTH_MODE=oidc: sign-in through an OpenID Connect provider
// (the `oidc-app-auth` package serves /auth/login, /auth/callback, /auth/logout and /auth/account).
import type { Context, MiddlewareHandler } from 'hono';
import { createOidcAuth, readConfig, type Provider } from 'oidc-app-auth';
import { oidcAuth, userOf } from 'oidc-app-auth/hono';
import type { Identity } from './users.ts';

export type AuthMode = 'none' | 'oidc';

export interface AuthLayer {
  mode: AuthMode;
  /** mounted on '*' after /api/health; absent in 'none' */
  middleware?: MiddlewareHandler;
  /** identity of the request, undefined when signed out; never called in 'none' */
  identify(c: Context): Identity | undefined;
  /**
   * Link to the person's account page at the provider, null while
   * the provider is not known to have one. Answers at once; absent in 'none'.
   */
  accountHref?(): string | null;
}

export const noAuth: AuthLayer = { mode: 'none', identify: () => undefined };

const REQUIRED_OIDC = ['OIDC_ISSUER', 'OIDC_CLIENT_ID', 'OIDC_CLIENT_SECRET', 'APP_URL'] as const;

/** Served without a session: the MCP endpoint and the feed for another app have their own tokens, the PWA shell must load offline, the legal pages are public. */
const PUBLIC_EXACT = new Set(['/api/health', '/mcp', '/api/v1/feed', '/manifest.webmanifest', '/sw.js', '/offline.html', '/about.html', '/privacy.html', '/terms.html']);
export const isPublicPath = (path: string): boolean => PUBLIC_EXACT.has(path) || path.startsWith('/icons/');

/** `provider`: for tests; by default the provider at OIDC_ISSUER. */
export function authFromEnv(env: NodeJS.ProcessEnv, provider?: Provider): AuthLayer {
  const mode = env.AUTH_MODE?.trim() || 'none';
  if (mode === 'none') return noAuth;
  if (mode !== 'oidc') throw new Error(`AUTH_MODE must be "none" or "oidc", got "${mode}"`);
  const missing = REQUIRED_OIDC.filter((key) => !env[key]?.trim());
  if (missing.length) throw new Error(`AUTH_MODE=oidc: missing ${missing.join(', ')}`);
  const config = readConfig(env);
  const auth = createOidcAuth({ config, appName: 'Trainerr', provider });

  // Any provider can be used, and only some announce an account page: /auth/account is asked in
  // the background (at start, then again as long as the answer is no), never while a request waits.
  let hasAccountPage = false;
  let asking = false;
  const askForAccountPage = () => {
    if (hasAccountPage || asking) return;
    asking = true;
    auth
      .handle(new Request(new URL(auth.accountPath(), config.appUrl)))
      .then((res) => { hasAccountPage = res?.status === 302; })
      .catch(() => {})
      .finally(() => { asking = false; });
  };
  askForAccountPage();

  return {
    mode: 'oidc',
    accountHref() {
      askForAccountPage();
      return hasAccountPage ? auth.accountPath() : null;
    },
    middleware: oidcAuth(auth, { public: isPublicPath }),
    identify(c) {
      const user = userOf(c);
      return user ? { sub: user.sub, name: user.name, isAdmin: user.isAdmin } : undefined;
    },
  };
}
