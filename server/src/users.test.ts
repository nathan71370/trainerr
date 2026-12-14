import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { openDb } from './db.ts';
import { cleanName, getUser, listUsers, memberFor, renameUser } from './users.ts';

const fresh = () => openDb(new DatabaseSync(':memory:'));

test('the first admin takes over the local member', () => {
  const db = fresh();
  assert.equal(memberFor(db, { sub: 'a', name: 'Ada', isAdmin: true }, 1), 1);
  const u = getUser(db, 1)!;
  assert.equal(u.oidc_sub, 'a');
  assert.equal(u.name, 'Ada');
  assert.equal(u.is_admin, 1);
});

test('a non-admin who comes first gets a new member, the later admin still takes member 1, a second admin gets a new one', () => {
  const db = fresh();
  assert.equal(memberFor(db, { sub: 'p', name: 'Pat', isAdmin: false }, 1), 2);
  assert.equal(memberFor(db, { sub: 'a', name: 'Ada', isAdmin: true }, 2), 1);
  assert.equal(memberFor(db, { sub: 'b', name: 'Bob', isAdmin: true }, 3), 3);
  assert.equal(listUsers(db).length, 3);
});

test('the same sub always gives the same member and keeps a renamed name', () => {
  const db = fresh();
  const id = memberFor(db, { sub: 'p', name: 'Pat', isAdmin: false }, 1);
  renameUser(db, id, 'Patou');
  assert.equal(memberFor(db, { sub: 'p', name: 'Pat', isAdmin: true }, 2), id);
  const u = getUser(db, id)!;
  assert.equal(u.name, 'Patou');
  assert.equal(u.is_admin, 1);
  assert.equal(listUsers(db).length, 2);
});

test('cleanName trims, caps at 40 characters and falls back to Membre', () => {
  assert.equal(cleanName(''), 'Membre');
  assert.equal(cleanName('   '), 'Membre');
  assert.equal(cleanName(undefined), 'Membre');
  assert.equal(cleanName('x'.repeat(300)).length, 40);
  assert.equal(cleanName('  Ada '), 'Ada');
});
