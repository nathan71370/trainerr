import type { DatabaseSync } from 'node:sqlite';

/** The local member: owns everything that existed before accounts. */
export const LOCAL_USER_ID = 1;

export interface UserRow {
  id: number;
  oidc_sub: string | null;
  name: string;
  is_admin: number;
  created_at: number;
}

export interface Identity {
  sub: string;
  name: string;
  isAdmin: boolean;
}

export function getUser(db: DatabaseSync, id: number): UserRow | undefined {
  return db.prepare('SELECT id, oidc_sub, name, is_admin, created_at FROM users WHERE id = ?').get(id) as UserRow | undefined;
}

export function listUsers(db: DatabaseSync): UserRow[] {
  return db.prepare('SELECT id, oidc_sub, name, is_admin, created_at FROM users ORDER BY id').all() as unknown as UserRow[];
}

/** Trimmed display name, at most 40 characters, 'Membre' when empty. */
export function cleanName(v: unknown): string {
  const s = typeof v === 'string' ? v.trim().slice(0, 40).trim() : '';
  return s || 'Membre';
}

/** Finds or creates the member of an OIDC identity; applies the claim rule. Returns the member id. */
export function memberFor(db: DatabaseSync, who: Identity, now: number): number {
  const admin = who.isAdmin ? 1 : 0;
  const known = db.prepare('SELECT id FROM users WHERE oidc_sub = ?').get(who.sub) as { id: number } | undefined;
  if (known) {
    db.prepare('UPDATE users SET is_admin = ? WHERE id = ?').run(admin, known.id);
    return known.id;
  }
  if (admin) {
    const claimed = db
      .prepare('UPDATE users SET oidc_sub = ?, name = ?, is_admin = 1 WHERE id = ? AND oidc_sub IS NULL')
      .run(who.sub, cleanName(who.name), LOCAL_USER_ID);
    if (Number(claimed.changes) > 0) return LOCAL_USER_ID;
  }
  const r = db.prepare('INSERT INTO users (oidc_sub, name, is_admin, created_at) VALUES (?, ?, ?, ?)').run(who.sub, cleanName(who.name), admin, now);
  return Number(r.lastInsertRowid);
}

export function renameUser(db: DatabaseSync, id: number, name: string): void {
  db.prepare('UPDATE users SET name = ? WHERE id = ?').run(cleanName(name), id);
}
