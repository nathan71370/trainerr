import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { processBridge } from './garminBridge.ts';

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
