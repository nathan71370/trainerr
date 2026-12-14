import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from './db.ts';
import { createMcpToken, deleteMcpToken, listMcpTokens, userForMcpToken } from './mcpTokens.ts';

function withUsers() {
  const db = openDb(':memory:');
  db.prepare("INSERT INTO users (id, oidc_sub, name, is_admin, created_at) VALUES (2, 'b', 'Bob', 0, 0)").run();
  return db;
}

test('a created token is returned once and stored hashed', () => {
  const db = withUsers();
  const { id, token } = createMcpToken(db, 2, 'Phone', 1000);
  assert.match(token, /^trn_[A-Za-z0-9_-]{43}$/);
  const rows = db.prepare('SELECT * FROM mcp_tokens').all() as Record<string, unknown>[];
  assert.equal(rows.length, 1);
  for (const row of rows) for (const v of Object.values(row)) assert.ok(!String(v).includes(token), 'no column holds the token');
  assert.deepEqual(listMcpTokens(db, 2), [{ id, label: 'Phone', createdAt: 1000, lastUsedAt: null }]);
  assert.equal(userForMcpToken(db, token, 2000), 2);
  assert.equal(listMcpTokens(db, 2)[0].lastUsedAt, 2000);
  assert.equal(userForMcpToken(db, `${token}x`, 3000), undefined);
});

test('a token can only be deleted by its owner', () => {
  const db = withUsers();
  const { id, token } = createMcpToken(db, 2, 'Phone', 1);
  assert.equal(deleteMcpToken(db, 1, id), false);
  assert.equal(userForMcpToken(db, token, 2), 2);
  assert.equal(deleteMcpToken(db, 2, id), true);
  assert.equal(userForMcpToken(db, token, 3), undefined);
});
