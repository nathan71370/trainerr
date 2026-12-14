import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { moveLegacyGarminTokens, processBridge } from './garminBridge.ts';

/** A fake bridge in JavaScript: same protocol, one JSON line per command. */
function fakeScript(body: string) {
  const dir = mkdtempSync(join(tmpdir(), 'trainerr-pont-'));
  const path = join(dir, 'pont.mjs');
  writeFileSync(path, `import { createInterface } from 'node:readline';\nconst rl = createInterface({ input: process.stdin });\nrl.on('line', (line) => { const cmd = JSON.parse(line); ${body} });\n`);
  return { path, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test('the bridge exchanges one JSON line per command, in order, then stops when closed', async () => {
  const s = fakeScript(`console.error('bavardage ignoré'); console.log(JSON.stringify({ ok: true, echo: cmd.n, tokens: process.env.GARMIN_TOKENS }));`);
  const bridge = processBridge({ command: process.execPath, args: [s.path], tokensDir: '/data/garmin' });
  assert.equal(bridge.available, true);
  const session = await bridge.open();
  const replies = await Promise.all([session.send({ cmd: 'a', n: 1 }), session.send({ cmd: 'b', n: 2 })]);
  assert.deepEqual(replies, [{ ok: true, echo: 1, tokens: '/data/garmin' }, { ok: true, echo: 2, tokens: '/data/garmin' }]);
  await session.close();
  await assert.rejects(session.send({ cmd: 'c' }));
  s.cleanup();
});

test('a bridge that dies midway returns an error instead of blocking the upload', async () => {
  const s = fakeScript(`process.exit(3);`);
  const session = await processBridge({ command: process.execPath, args: [s.path], tokensDir: '/data/garmin' }).open();
  const reply = await session.send({ cmd: 'activity' });
  assert.equal(reply.ok, false);
  assert.match((reply as { error: string }).error, /pont Garmin/);
  await session.close();
  s.cleanup();
});

test('a silent bridge is abandoned after the timeout', async () => {
  const s = fakeScript(`/* never answers */`);
  const session = await processBridge({ command: process.execPath, args: [s.path], tokensDir: '/data/garmin', timeoutMs: 80 }).open();
  const reply = await session.send({ cmd: 'activity' });
  assert.equal(reply.ok, false);
  assert.match((reply as { error: string }).error, /ne répond pas/);
  await session.close();
  s.cleanup();
});

test('without Python installed, the bridge reports itself unavailable', async () => {
  const bridge = processBridge({ command: '/chemin/absent/python', args: ['pont.py'], tokensDir: '/data/garmin' });
  assert.equal(bridge.available, false);
  await assert.rejects(bridge.open());
});

test('legacy token files move to garmin/1 once', () => {
  const dir = mkdtempSync(join(tmpdir(), 'trainerr-tokens-'));
  mkdirSync(join(dir, 'garmin'));
  writeFileSync(join(dir, 'garmin', 'oauth1_token.json'), '{"a":1}');
  moveLegacyGarminTokens(dir);
  assert.equal(existsSync(join(dir, 'garmin', 'oauth1_token.json')), false);
  assert.equal(existsSync(join(dir, 'garmin', '1', 'oauth1_token.json')), true);
  moveLegacyGarminTokens(dir);
  assert.deepEqual(readdirSync(join(dir, 'garmin')), ['1']);
  assert.deepEqual(readdirSync(join(dir, 'garmin', '1')), ['oauth1_token.json']);
  // only numeric folders: untouched
  mkdirSync(join(dir, 'garmin', '2'));
  moveLegacyGarminTokens(dir);
  assert.deepEqual(readdirSync(join(dir, 'garmin')).sort(), ['1', '2']);
  // no garmin folder at all: nothing happens, nothing is created
  const empty = mkdtempSync(join(tmpdir(), 'trainerr-tokens-'));
  moveLegacyGarminTokens(empty);
  assert.equal(existsSync(join(empty, 'garmin')), false);
  rmSync(dir, { recursive: true, force: true });
  rmSync(empty, { recursive: true, force: true });
});
