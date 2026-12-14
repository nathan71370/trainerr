import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rateLimit } from './rateLimit.ts';

test('the 31st request of an hour is refused, the window slides, members are separate', () => {
  let t = 0;
  const allowed = rateLimit(() => t, 30, 3_600_000);
  for (let i = 0; i < 30; i++) { t = i * 1000; assert.ok(allowed(1), `request ${i + 1}`); }
  t = 31_000;
  assert.equal(allowed(1), false);
  assert.ok(allowed(2), 'another member is not affected');
  t = 3_600_000; // the first request (at 0) leaves the window
  assert.ok(allowed(1));
  assert.equal(allowed(1), false, 'the second one (at 1 s) is still inside');
});

test('refund gives back the latest counted request', () => {
  const allowed = rateLimit(() => 0, 2, 1000);
  assert.ok(allowed(1));
  assert.ok(allowed(1));
  assert.equal(allowed(1), false);
  allowed.refund(1);
  assert.ok(allowed(1));
});
