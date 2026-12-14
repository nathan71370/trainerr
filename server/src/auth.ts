// Who is making the request. AUTH_MODE=none (default): nobody signs in, everything belongs to the
// local member, as before accounts. AUTH_MODE=oidc: sign-in through an OpenID Connect provider
// (the `oidc-app-auth` package serves /auth/login, /auth/callback and /auth/logout).
import type { Context, MiddlewareHandler } from 'hono';
import { createOidcAuth, readConfig } from 'oidc-app-auth';
import { oidcAuth, userOf } from 'oidc-app-auth/hono';
import type { Identity } from './users.ts';

export type AuthMode = 'none' | 'oidc';

export interface AuthLayer {
  mode: AuthMode;
  /** mounted on '*' after /api/health; absent in 'none' */
  middleware?: MiddlewareHandler;
  /** identity of the request, undefined when signed out; never called in 'none' */
  identify(c: Context): Identity | undefined;
}

export const noAuth: AuthLayer = { mode: 'none', identify: () => undefined };

const REQUIRED_OIDC = ['OIDC_ISSUER', 'OIDC_CLIENT_ID', 'OIDC_CLIENT_SECRET', 'APP_URL'] as const;

/** Served without a session: the MCP endpoint has its own token, the PWA shell must load offline. */
const PUBLIC_EXACT = new Set(['/api/health', '/mcp', '/manifest.webmanifest', '/sw.js', '/offline.html']);
export const isPublicPath = (path: string): boolean => PUBLIC_EXACT.has(path) || path.startsWith('/icons/');

export function authFromEnv(env: NodeJS.ProcessEnv): AuthLayer {
  const mode = env.AUTH_MODE?.trim() || 'none';
  if (mode === 'none') return noAuth;
  if (mode !== 'oidc') throw new Error(`AUTH_MODE must be "none" or "oidc", got "${mode}"`);
  const missing = REQUIRED_OIDC.filter((key) => !env[key]?.trim());
  if (missing.length) throw new Error(`AUTH_MODE=oidc: missing ${missing.join(', ')}`);
  const auth = createOidcAuth({ config: readConfig(env), appName: 'Trainerr' });
  return {
    mode: 'oidc',
    middleware: oidcAuth(auth, { public: isPublicPath }),
    identify(c) {
      const user = userOf(c);
      return user ? { sub: user.sub, name: user.name, isAdmin: user.isAdmin } : undefined;
    },
  };
}
