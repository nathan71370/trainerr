import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keyBoxFromSecret, keyBoxOf, serverKeyBox } from './keyBox.ts';

const KEY = 'sk-ant-api03-example-key-0123456789abcdef';

test('a sealed key opens again with the same secret, for the same account only', () => {
  const box = keyBoxFromSecret('a long random string');
  const sealed = box.seal(KEY, 7);
  assert.equal(box.open(sealed, 7), KEY);
  assert.equal(keyBoxFromSecret('a long random string').open(sealed, 7), KEY, 'the same secret after a restart');
  assert.equal(box.open(sealed, 8), null, 'moved to another account');
  assert.ok(!Buffer.from(sealed).toString('latin1').includes('example-key'), 'no plain text inside');
});

test('every write gets its own IV: the same key never seals to the same bytes', () => {
  const box = keyBoxFromSecret('s');
  const a = Buffer.from(box.seal(KEY, 1));
  const b = Buffer.from(box.seal(KEY, 1));
  assert.notDeepEqual(a, b);
  assert.notDeepEqual(a.subarray(1, 13), b.subarray(1, 13));
});

test('a wrong secret, a tampered or truncated value: null, never a throw', () => {
  const sealed = Buffer.from(keyBoxFromSecret('right').seal(KEY, 1));
  assert.equal(keyBoxFromSecret('wrong').open(sealed, 1), null);
  for (const i of [0, 5, 20, sealed.length - 1]) {
    const bad = Buffer.from(sealed);
    bad[i] ^= 0x01;
    assert.equal(keyBoxFromSecret('right').open(bad, 1), null, `byte ${i} flipped`);
  }
  assert.equal(keyBoxFromSecret('right').open(sealed.subarray(0, 20), 1), null);
  assert.equal(keyBoxFromSecret('right').open(new Uint8Array(0), 1), null);
  assert.throws(() => keyBoxOf(new Uint8Array(16)));
});

test('the server box exists only with a SECRET_KEY of 16 characters or more', () => {
  assert.equal(serverKeyBox(undefined), null);
  assert.equal(serverKeyBox(''), null);
  assert.equal(serverKeyBox('too-short'), null);
  const box = serverKeyBox('0123456789abcdef')!;
  assert.equal(box.open(box.seal(KEY, 3), 3), KEY);
});

test('the layout is [1][12-byte IV][16-byte tag][ciphertext] and is bound to the account', () => {
  const sealed = Buffer.from(keyBoxFromSecret('s').seal(KEY, 1));
  assert.equal(sealed[0], 1);
  assert.equal(sealed.length, 1 + 12 + 16 + Buffer.byteLength(KEY));
});
