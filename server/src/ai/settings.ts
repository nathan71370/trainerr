// A member's AI service: provider, key (sealed), service address and model. The key never leaves this
// module in clear except through `storedKey`, for one request at a time.
import type { Context, Hono } from 'hono';
import type { DatabaseSync } from 'node:sqlite';
import type { KeyBox } from './keyBox.ts';
import type { AiProvider, AiSettingsView } from './types.ts';

/** A key is printable ASCII without spaces (anything that can go in a header), 20 to 300 characters. */
const KEY_SHAPE = /^[\x21-\x7e]{20,300}$/;
const MODEL_SHAPE = /^[\x21-\x7e]{1,100}$/;
const MAX_URL = 300;

type Row = { user_id: number; provider: AiProvider; key_cipher: Uint8Array; key_last4: string; base_url: string | null; model: string | null };

const rowOf = (db: DatabaseSync, userId: number) => db.prepare('SELECT * FROM ai_settings WHERE user_id = ?').get(userId) as Row | undefined;

const view = (r: Row): AiSettingsView => ({ provider: r.provider, keyLast4: r.key_last4, baseUrl: r.base_url, model: r.model });

/** The member's key opened for one request, or why there is none. */
export function storedKey(db: DatabaseSync, box: KeyBox, userId: number):
  { provider: AiProvider; apiKey: string; baseUrl: string | null; model: string | null } | 'none' | 'unreadable' {
  const r = rowOf(db, userId);
  if (!r) return 'none';
  const apiKey = box.open(r.key_cipher, userId);
  return apiKey === null ? 'unreadable' : { provider: r.provider, apiKey, baseUrl: r.base_url, model: r.model };
}

class Invalid extends Error {}
const bad = (message: string): never => { throw new Invalid(message); };

/** An https:// address without credentials, query or fragment, trailing slashes dropped; null for empty. */
function baseUrlOf(v: unknown): string | null {
  if (v === null || v === '') return null;
  const BAD = 'L’adresse du service doit être une adresse https:// complète (300 caractères au plus).';
  if (typeof v !== 'string' || v.trim().length > MAX_URL) return bad(BAD);
  let url: URL;
  try { url = new URL(v.trim()); } catch { return bad(BAD); }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return bad(BAD);
  return `${url.origin}${url.pathname}`.replace(/\/+$/, '');
}

function modelOf(v: unknown): string | null {
  if (v === null || v === '') return null;
  const s = typeof v === 'string' ? v.trim() : '';
  if (!MODEL_SHAPE.test(s)) return bad('Le nom du modèle fait 100 caractères au plus, sans espace.');
  return s;
}

const has = (o: Record<string, unknown>, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** `GET|PUT|DELETE /api/ai/settings`; without a box (no SECRET_KEY) they answer 404 like the other optional features. */
export function aiSettingsRoutes(app: Hono, o: { db: DatabaseSync; box: KeyBox | null; me: (c: Context) => number; now: () => number }): void {
  const { db, box, me, now } = o;

  app.use('/api/ai/*', async (c, next) => {
    if (!box) return c.json({ error: 'indisponible' }, 404);
    await next();
    c.res.headers.set('Cache-Control', 'private, no-store');
  });

  app.get('/api/ai/settings', (c) => {
    const r = rowOf(db, me(c));
    return c.json({ settings: r ? view(r) : null });
  });

  app.put('/api/ai/settings', async (c) => {
    const uid = me(c);
    try {
      const raw = await c.req.json().catch(() => null);
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return bad('Demande invalide.');
      const b = raw as Record<string, unknown>;
      if (b.provider !== 'anthropic' && b.provider !== 'openai') return bad('Fournisseur inconnu : anthropic ou openai.');
      const provider: AiProvider = b.provider;
      let apiKey: string | undefined;
      if (has(b, 'key') && b.key !== null && b.key !== '') {
        const k = typeof b.key === 'string' ? b.key.trim() : '';
        if (!KEY_SHAPE.test(k)) return bad('Colle la clé telle que ton service la donne (20 à 300 caractères, sans espace).');
        apiKey = k;
      }
      const baseUrl = has(b, 'baseUrl') ? baseUrlOf(b.baseUrl) : undefined;
      const model = has(b, 'model') ? modelOf(b.model) : undefined;
      const cur = rowOf(db, uid);
      if (provider === 'anthropic' && baseUrl) return bad('Le service d’Anthropic n’a pas d’adresse à régler : laisse ce champ vide.');
      const changed = !!cur && cur.provider !== provider;
      if (!apiKey && (!cur || changed)) return bad('Colle la clé de ton service d’IA.');
      // The address decides where the key is sent: a new address needs the key pasted again (a borrowed session must not redirect the stored one).
      const nextUrl = provider === 'anthropic' ? null : baseUrl !== undefined ? baseUrl : changed ? null : (cur?.base_url ?? null);
      if (!apiKey && nextUrl !== (cur?.base_url ?? null)) return bad('Tu changes l’adresse du service : colle aussi la clé, pour qu’elle ne parte pas ailleurs sans ton accord.');
      // Another provider: its address and model from before make no sense any more, unless given now.
      const row = {
        cipher: apiKey ? box!.seal(apiKey, uid) : cur!.key_cipher,
        last4: apiKey ? apiKey.slice(-4) : cur!.key_last4,
        baseUrl: nextUrl,
        model: model !== undefined ? model : changed ? null : (cur?.model ?? null),
      };
      if (provider === 'openai' && (!row.baseUrl || !row.model)) return bad('Un service compatible OpenAI demande son adresse https:// et le nom du modèle.');
      db.prepare(`INSERT INTO ai_settings (user_id, provider, key_cipher, key_last4, base_url, model, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (user_id) DO UPDATE SET provider = excluded.provider, key_cipher = excluded.key_cipher, key_last4 = excluded.key_last4,
        base_url = excluded.base_url, model = excluded.model, updated_at = excluded.updated_at`).run(uid, provider, row.cipher, row.last4, row.baseUrl, row.model, now());
      return c.json(view(rowOf(db, uid)!));
    } catch (err) {
      if (err instanceof Invalid) return c.json({ error: err.message }, 400);
      throw err;
    }
  });

  app.delete('/api/ai/settings', (c) => {
    db.prepare('DELETE FROM ai_settings WHERE user_id = ?').run(me(c));
    return c.body(null, 204);
  });
}
