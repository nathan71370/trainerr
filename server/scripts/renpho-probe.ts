/**
 * A look at a real Renpho Health account, to check what `src/renphoCloud.ts` assumes about the unofficial cloud.
 * Run by the account's owner, from `server/`:
 *
 *   RENPHO_EMAIL=… RENPHO_PASSWORD=… node --experimental-strip-types scripts/renpho-probe.ts
 *
 * One login, page 1 of the body-composition store, page 1 of each classic table. It prints whether the login worked,
 * how many measurements each store gave, and every field of the newest measurement of each store, sorted by name.
 * It writes nothing anywhere, and never prints the password, the token, an id or the e-mail.
 * Exit code 1, with the kind of error, when anything fails.
 */
import { createRenphoCloud, RenphoError, type RawMeasure, type RenphoCloud, type RenphoErrorKind } from '../src/renphoCloud.ts';

/** What the probe could read before it failed, and the kind of the first failure. */
export class ProbeFailure extends Error {
  kind: RenphoErrorKind | 'error';
  output: string;
  constructor(kind: ProbeFailure['kind'], output: string) {
    super(`probe failed (${kind})`);
    this.name = 'ProbeFailure';
    this.kind = kind;
    this.output = output;
  }
}

/** never the error itself: it could carry a piece of the request */
const kindOf = (err: unknown): ProbeFailure['kind'] => (err instanceof RenphoError ? err.kind : 'error');
const count = (n: number) => `${n} measurement${n === 1 ? '' : 's'} on page 1`;

/** Names whose value could tell whose account this is: the value is not printed, only its length. */
const PERSONAL = /mac|serial|^sn$|email|phone|token|password|name|account|avatar|url|address/i;

/** A value as printed: figures and short texts as they are, an id or anything personal only described. */
function shown(name: string, value: unknown): string {
  if (name !== 'timeZone' && PERSONAL.test(name) && value !== null && value !== '') return `(hidden, ${String(value).length} characters)`;
  if ((typeof value === 'string' || typeof value === 'number') && /^-?\d{12,}$/.test(String(value))) return `(id, ${String(value).replace('-', '').length} digits)`;
  const text = JSON.stringify(value) ?? 'undefined';
  return typeof value === 'object' && value !== null ? `(${Array.isArray(value) ? 'list' : 'object'}, ${text.length} characters)` : text;
}

/** The newest row of what was read, whichever way the store sorts. */
function newest(rows: RawMeasure[]): RawMeasure | null {
  const at = (r: RawMeasure) => Number(r.timeStamp) || 0;
  return rows.reduce<RawMeasure | null>((best, r) => (!best || at(r) > at(best) ? r : best), null);
}

function fields(title: string, row: RawMeasure | null): string[] {
  if (!row) return [];
  return [`${title}:`, ...Object.keys(row).sort().map((name) => `  ${name} = ${shown(name, row[name])}`)];
}

/**
 * The report as text. Rejects with a ProbeFailure (the lines read so far and the kind of the first error) when the
 * login or a store fails.
 */
export async function probe(cloud: Pick<RenphoCloud, 'login' | 'bodyCompositionPage' | 'classicTables' | 'classicPage'>, email: string, password: string): Promise<string> {
  const lines: string[] = [];
  let failed: ProbeFailure['kind'] | null = null;
  const fail = (what: string, err: unknown) => {
    failed ??= kindOf(err);
    lines.push(`${what}: failed (${kindOf(err)})${err instanceof RenphoError && err.where ? ` - ${err.where}` : ''}`);
  };

  let session;
  try {
    session = await cloud.login(email, password);
  } catch (err) {
    fail('login', err);
    throw new ProbeFailure(failed!, lines.join('\n'));
  }
  lines.push('login: ok');

  try {
    const rows = await cloud.bodyCompositionPage(session, 1);
    lines.push(`body composition store: ${count(rows.length)}`, ...fields('newest body composition measurement', newest(rows)));
  } catch (err) {
    fail('body composition store', err);
  }

  try {
    const tables = await cloud.classicTables(session);
    lines.push(`classic tables: ${tables.length}`);
    const all: RawMeasure[] = [];
    for (const [i, table] of tables.entries()) {
      // a table's name is not printed: it is derived from the account
      try {
        const rows = await cloud.classicPage(session, table, 1);
        lines.push(`classic table ${i + 1}: ${count(rows.length)}`);
        all.push(...rows);
      } catch (err) {
        fail(`classic table ${i + 1}`, err);
      }
    }
    lines.push(...fields('newest classic measurement (of page 1: this store may come oldest first)', newest(all)));
  } catch (err) {
    fail('classic tables', err);
  }

  if (failed) throw new ProbeFailure(failed, lines.join('\n'));
  lines.push('', 'These are the figures of a real person: check what you paste before sharing it.');
  return lines.join('\n');
}

// ---- run as a script ----

if (import.meta.main) {
  const email = process.env.RENPHO_EMAIL?.trim();
  const password = process.env.RENPHO_PASSWORD;
  if (!email || !password) {
    console.error('Set RENPHO_EMAIL and RENPHO_PASSWORD in the environment.');
    process.exit(1);
  }
  try {
    console.log(await probe(createRenphoCloud({ now: Date.now }), email, password));
  } catch (err) {
    if (err instanceof ProbeFailure && err.output) console.log(err.output);
    console.error(`failed: ${err instanceof ProbeFailure ? err.kind : 'error'}`);
    process.exit(1);
  }
}
