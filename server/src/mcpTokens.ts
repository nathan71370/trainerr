import { createHash, randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

/**
 * Personal MCP tokens. A token is shown once at creation; only its SHA-256
 * hash is stored, so a leaked database does not leak working tokens.
 */

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

export function createMcpToken(db: DatabaseSync, userId: number, label: string, now: number): { id: number; token: string } {
  const token = `trn_${randomBytes(32).toString('base64url')}`;
  const r = db.prepare('INSERT INTO mcp_tokens (user_id, token_hash, label, created_at) VALUES (?, ?, ?, ?)').run(userId, hash(token), label, now);
  return { id: Number(r.lastInsertRowid), token };
}

export function listMcpTokens(db: DatabaseSync, userId: number): { id: number; label: string; createdAt: number; lastUsedAt: number | null }[] {
  const rows = db.prepare('SELECT id, label, created_at, last_used_at FROM mcp_tokens WHERE user_id = ? ORDER BY id').all(userId) as {
    id: number; label: string; created_at: number; last_used_at: number | null;
  }[];
  return rows.map((r) => ({ id: r.id, label: r.label, createdAt: r.created_at, lastUsedAt: r.last_used_at }));
}

export function deleteMcpToken(db: DatabaseSync, userId: number, id: number): boolean {
  return Number(db.prepare('DELETE FROM mcp_tokens WHERE id = ? AND user_id = ?').run(id, userId).changes) > 0;
}

/** The member a token belongs to (and stamps its last use), or undefined. */
export function userForMcpToken(db: DatabaseSync, token: string, now: number): number | undefined {
  const row = db.prepare('SELECT id, user_id FROM mcp_tokens WHERE token_hash = ?').get(hash(token)) as { id: number; user_id: number } | undefined;
  if (!row) return undefined;
  db.prepare('UPDATE mcp_tokens SET last_used_at = ? WHERE id = ?').run(now, row.id);
  return row.user_id;
}
