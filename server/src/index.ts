import { serve } from '@hono/node-server';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';
import { authFromEnv, type AuthLayer } from './auth.ts';
import { openDb } from './db.ts';
import { LOCAL_USER_ID } from './users.ts';
import { moveLegacyGarminTokens, processBridge } from './garminBridge.ts';
import { createGarminSync, type GarminSync } from './garminSync.ts';
import { webPushSender } from './webPush.ts';
import { createSafeFetch } from './ai/safeFetch.ts';
import { serverKeyBox } from './ai/keyBox.ts';
import type { AiOptions } from './ai/types.ts';
import { parsePushHosts, type PushSender } from './push.ts';
import { REVIEW_TICK_MS as TICK_MS } from './ai/review.ts';
import { googleHealthFromEnv } from './googleHealth.ts';

const port = Number(process.env.PORT ?? 3000);
const here = fileURLToPath(new URL('.', import.meta.url));
const dataDir = process.env.DATA_DIR ?? join(here, '..', '..', 'data');
const staticDir = process.env.STATIC_DIR ?? join(here, '..', '..', 'client', 'dist');

// AUTH_MODE=oidc: sign-in through an OpenID Connect provider; a half configuration stops the server.
let auth: AuthLayer;
try {
  auth = authFromEnv(process.env);
} catch (err) {
  console.error(`${(err as Error).message}\nArrêt.`);
  process.exit(1);
}

// HOME_URL: the home button of the header leaves for this address (a start page listing the apps); none without it.
// Anything but an http(s) address starts the app without the button instead of stopping it.
let homeHref: string | null = process.env.HOME_URL?.trim() || null;
if (homeHref && !/^https?:\/\//i.test(homeHref)) {
  console.error('Bouton d’accueil désactivé : HOME_URL n’est pas une adresse http(s).');
  homeHref = null;
}

const db = openDb(join(dataDir, 'trainerr.db'));
// Garmin Connect: Python bridge next to the server, token in the data volume.
const garminDir = process.env.GARMIN_DIR ?? join(here, '..', 'garmin');
moveLegacyGarminTokens(dataDir);
const syncs = new Map<number, GarminSync>();
const garmin = (userId: number): GarminSync => {
  let sync = syncs.get(userId);
  if (!sync) {
    sync = createGarminSync({
      db,
      userId,
      bridge: processBridge({
        command: process.env.GARMIN_PYTHON ?? join(garminDir, '.venv', 'bin', 'python'),
        args: [join(garminDir, 'bridge.py')],
        tokensDir: join(dataDir, 'garmin', String(userId)),
      }),
    });
    syncs.set(userId, sync);
  }
  return sync;
};
// Web Push: only with sign-in (alone there is nobody to notify); the VAPID pair is created in the database on first start.
// A wrong configuration (VAPID_SUBJECT) or any other failure starts the app without notifications instead of stopping it.
let push: PushSender | undefined;
if (auth.mode === 'oidc') {
  try {
    push = webPushSender(db, process.env.VAPID_SUBJECT?.trim() || process.env.APP_URL?.trim() || 'https://localhost', parsePushHosts(process.env.PUSH_HOSTS));
  } catch (err) {
    // the message of webPushSender's own check names the variable, never a key; anything else is reported by its type only
    const why = err instanceof Error && err.message.startsWith('VAPID_SUBJECT') ? err.message : `erreur ${err instanceof Error ? err.name : 'inconnue'}`;
    console.error(`Notifications désactivées : ${why}.`);
  }
}
// AI coach: needs SECRET_KEY (16 characters or more) to seal the members' keys; without it the feature is off.
const aiBox = serverKeyBox(process.env.SECRET_KEY);
let ai: AiOptions | null = null;
if (aiBox) {
  ai = { box: aiBox, fetch: createSafeFetch({ allowedHosts: (process.env.AI_ALLOWED_HOSTS ?? '').split(',') }) };
} else {
  console.log('Coach IA désactivé : SECRET_KEY (16 caractères au moins) n’est pas défini.');
}
// Body weight from Google Health: needs its OAuth client, APP_URL (the redirect URI) and SECRET_KEY (the tokens are sealed).
const googleHealth = googleHealthFromEnv(process.env, aiBox);
if (!googleHealth && (process.env.GOOGLE_HEALTH_CLIENT_ID || process.env.GOOGLE_HEALTH_CLIENT_SECRET)) {
  console.log('Google Health désactivé : il faut GOOGLE_HEALTH_CLIENT_ID, GOOGLE_HEALTH_CLIENT_SECRET, APP_URL et SECRET_KEY.');
}
// Body composition from a Renpho scale: the members' logins are sealed, so it needs SECRET_KEY too.
const renpho = aiBox ? { box: aiBox } : null;
if (!renpho) console.log('Balance Renpho désactivée : SECRET_KEY (16 caractères au moins) n’est pas défini.');
// The background beat (automatic weekly reviews, Google Health and Renpho imports) every 5 minutes; the timer never keeps the process alive.
const onTick = (tick: (nowMs: number) => Promise<void>) => {
  setInterval(() => void tick(Date.now()), TICK_MS).unref();
};
const app = createApp({ db, mediaDir: join(dataDir, 'media'), staticDir, garmin, auth, homeHref, push, ai, googleHealth, renpho, onTick });

serve({ fetch: app.fetch, port, hostname: '0.0.0.0' }, (info) => {
  console.log(`Trainerr écoute sur http://0.0.0.0:${info.port} (statique: ${staticDir}, data: ${dataDir}, garmin: ${garmin(LOCAL_USER_ID).status().available ? 'disponible' : 'absent'}, connexion: ${auth.mode})`);
});
