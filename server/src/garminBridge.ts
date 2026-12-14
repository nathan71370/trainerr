/**
 * Starts the Python bridge (garmin/bridge.py) and talks to it in JSON lines.
 * One process per session: it logs in to Garmin once, handles the
 * commands in sequence, then stops when its input is closed.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import type { BridgeReply, BridgeSession, GarminBridge } from './garminSync.ts';

export interface ProcessBridgeOptions {
  /** Python interpreter of the environment where garminconnect is installed */
  command: string;
  args: string[];
  /** folder of the Garmin token (in the data volume) */
  tokensDir: string;
  /** timeout per command; a Garmin login can take several seconds */
  timeoutMs?: number;
}

export function processBridge({ command, args, tokensDir, timeoutMs = 120_000 }: ProcessBridgeOptions): GarminBridge {
  const available = existsSync(command) && args.every((a) => !a.endsWith('.py') || existsSync(a));
  return {
    available,
    async open(): Promise<BridgeSession> {
      if (!available) throw new Error('pont Garmin introuvable');
      const child = spawn(command, args, { env: { ...process.env, GARMIN_TOKENS: tokensDir }, stdio: ['pipe', 'pipe', 'inherit'] });
      const waiting: ((reply: BridgeReply) => void)[] = [];
      let dead: string | null = null;
      const die = (reason: string) => {
        if (dead) return;
        dead = reason;
        for (const resolve of waiting.splice(0)) resolve({ ok: false, error: reason, kind: 'other' });
      };
      createInterface({ input: child.stdout }).on('line', (line) => {
        const resolve = waiting.shift();
        if (!resolve) return;
        try {
          resolve(JSON.parse(line) as BridgeReply);
        } catch {
          resolve({ ok: false, error: 'réponse illisible du pont Garmin', kind: 'other' });
        }
      });
      child.on('error', (e) => die(`pont Garmin impossible à lancer : ${e.message}`));
      child.on('exit', (code) => die(`le pont Garmin s’est arrêté (code ${code ?? '?'})`));
      child.stdin.on('error', () => {}); // write after the bridge died: already reported by 'exit'

      return {
        send(cmd) {
          if (dead) return Promise.reject(new Error(dead));
          return new Promise<BridgeReply>((resolve) => {
            let settled = false;
            const done = (reply: BridgeReply) => {
              if (settled) return;
              settled = true;
              clearTimeout(timer);
              resolve(reply);
            };
            const timer = setTimeout(() => {
              // replies come in order: a silent bridge is lost, stop it
              child.kill();
              die('le pont Garmin ne répond pas');
              done({ ok: false, error: 'le pont Garmin ne répond pas', kind: 'other' });
            }, timeoutMs);
            waiting.push(done);
            child.stdin.write(`${JSON.stringify(cmd)}\n`);
          });
        },
        close() {
          return new Promise<void>((resolve) => {
            if (child.exitCode !== null || child.signalCode !== null) return resolve();
            const force = setTimeout(() => child.kill(), 5000);
            child.once('exit', () => {
              clearTimeout(force);
              resolve();
            });
            dead ??= 'pont Garmin fermé';
            child.stdin.end();
          });
        },
      };
    },
  };
}

/**
 * Before accounts there was one Garmin token directly in `<dataDir>/garmin`; it belongs to member 1.
 * Moves those files into `garmin/1/`. Idempotent: numeric folders (one per member) stay where they are.
 */
export function moveLegacyGarminTokens(dataDir: string): void {
  const root = join(dataDir, 'garmin');
  if (!existsSync(root)) return;
  const legacy = readdirSync(root).filter((name) => !/^\d+$/.test(name));
  if (legacy.length === 0) return;
  const target = join(root, '1');
  mkdirSync(target, { recursive: true });
  for (const name of legacy) renameSync(join(root, name), join(target, name));
}
