# Body Composition (Renpho) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A member links their Renpho Health account once; their weigh-ins arrive by themselves and a "Corps" block in the Stats tab shows smoothed body trends next to the training done per body zone.

**Architecture:** A protocol client for the unofficial Renpho cloud (`renphoCloud.ts`, pure, `fetch` injected), a per-member link service modelled on `googleHealth.ts` (`renpho.ts`: sealed credentials, background beat, routes), a storage module (`bodyMeasures.ts`), pure trend and zone maths (`body.ts`) behind `GET /api/body`, then two client pieces (Settings block, "Corps" block), the AI context and one MCP tool.

**Tech Stack:** Node 26, Hono, `node:sqlite`, `node:crypto` (AES-128-ECB), React 19, Vitest (client), `node --test` (server). No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-26-body-composition-design.md` — read it first; this plan argues from it.

## Global Constraints

- Public repository: nothing personal in code, tests, fixtures, commit messages. Fixtures are invented values. Code, comments and commits in English; interface text in French.
- Requests go to `https://cloud.renpho.com` only, with a 10 s deadline. A password or token is never logged, never in a JSON answer, never in an error message.
- Body figures are member-only: never in the feed, member pages, ranking, copied programmes, push.
- `AUTH_MODE=none` keeps working. `SECRET_KEY` absent: the feature is off and says so.
- Schema in `server/src/db.ts` (`CREATE TABLE IF NOT EXISTS`); no data migration is needed.
- Phone first: every screen checked at 375 px, then tablet, light and dark. Inkrr tokens, charts from `client/src/components/charts.tsx`.
- Every figure shown is a trend (7-day mean, at least 3 day values); a change needs 14 days between its two ends.
- Never push; commit on the local branch `next` after each task.
- Run server tests in Docker (the host has Node 20): `docker run --rm -v "$PWD":/app -w /app/server node:26-bookworm-slim node --test --experimental-strip-types src/<file>.test.ts`. Client: same image, `-w /app/client`, `npx vitest run <file>`. Typecheck: `-w /app`, `npm run typecheck`. The full server `npm test` ends with a python step that fails in this image: run the node part only.

## Review Focus

1. A measurement with fields missing, null, zero or a string (`"66.2"`): stored with NULL for what is unusable, never a crash, never a guessed value. → Task 3.
2. Two weigh-ins the same day, and a weigh-in just after midnight in a time zone other than the server's: the day value is the first of the *local* day. → Task 3.
3. The cloud answers something that is not the expected envelope (HTML error page, empty body, `data` that does not decrypt): one French `last_error`, no retry storm, the app keeps answering. → Tasks 1 and 4.
4. A member with weights but no body measure, or measures from a 4-electrode scale only: the Stats tab shows what it shows today plus what exists; no empty zone block. → Tasks 5 and 7.
5. The member changes their Renpho password, or disconnects while an import is running: the import stops cleanly, nothing is written after the disconnect. → Task 4.

---

### Task 1: Renpho cloud protocol client

**Files:**
- Create: `server/src/renphoCloud.ts`, `server/src/renphoCloud.test.ts`, `server/src/renphoFake.ts` (test helper, like `testHelpers.ts`; add it to the build exclusions in `server/tsconfig.json` next to `testHelpers.ts`)

**Interfaces:**
- Produces:
  ```ts
  export const HOST = 'cloud.renpho.com';
  export type RenphoErrorKind = 'credentials' | 'token' | 'rate' | 'no-answer' | 'refused';
  export class RenphoError extends Error { kind: RenphoErrorKind; retryAfterMs?: number }
  export interface RenphoSession { token: string; renphoUserId: string; expAt: number | null }
  export type RawMeasure = Record<string, unknown>;
  export function encrypt(json: unknown): string;          // base64 AES-128-ECB PKCS7
  export function decrypt(b64: string): unknown;           // throws RenphoError('refused') when it does not decrypt or parse
  export function createRenphoCloud(o: { fetch?: typeof fetch; now: () => number }): {
    login(email: string, password: string): Promise<RenphoSession>;
    /** one page of the 8-electrode store, newest first */
    bodyCompositionPage(s: RenphoSession, page: number): Promise<RawMeasure[]>;
    /** the classic tables of the account's own user */
    classicTables(s: RenphoSession): Promise<string[]>;
    classicPage(s: RenphoSession, table: string, page: number): Promise<RawMeasure[]>;
  };
  // renphoFake.ts
  export function fakeRenpho(o: { email: string; password: string; body?: RawMeasure[]; classic?: RawMeasure[] }): {
    fetch: typeof fetch; calls: { path: string; headers: Record<string,string>; body: unknown }[];
    killToken(): void; rateLimit(retryAfterSeconds?: number): void; breakWith(text: string): void;
  };
  ```
- Protocol values (from the spec): key `ed*wijdi$h6fe3ew`; paths `renpho-aggregation/user/login`, `renpho-aggregation/device/count`, `RenphoHealth/scale/queryBodyCompositionMeasureData`, `RenphoHealth/scale/queryAllMeasureDataList`; headers `appVersion: 7.0.0`, `platform: web`, then `token`, `userId`; login body `{questionnaire:{}, login:{email,password,areaCode:'US',appRevision:'7.0.0',cellphoneType:'web',systemType:'11',platform:'web'}, bindingList:{deviceTypes:['01'…'14' hexadecimal, never empty]}}`; success code `101`; token-dead codes `401`, `403`, `40001`; page body `{pageNum, pageSize: 100, userIds:[renphoUserId], tableName}`; `device/count` sends an encrypted empty array, and retries once with `{}` when refused.
- Error mapping: login answered with a non-101 code → `credentials`; token-dead code → `token`; HTTP 429 → `rate` with `retryAfterMs` (`Retry-After` seconds, else 15 min); network error or deadline → `no-answer`; anything else → `refused`. `expAt` above 1e11 is milliseconds, otherwise seconds; store milliseconds.

- [ ] **Step 1: Write the failing tests** in `renphoCloud.test.ts` (the fake encrypts and decrypts for real, with its own copy of the algorithm):
  - `encrypt then decrypt gives the value back`; `decrypt('not base64 at all')` throws `RenphoError` kind `refused`.
  - `login sends platform web and appVersion below 8, and returns the session`: assert `calls[0].headers.platform === 'web'`, `calls[0].body.login.email`, session `{token, renphoUserId, expAt}` with `expAt` in ms for a seconds input and for a ms input.
  - `a wrong password is 'credentials'`; `a dead token is 'token'`; `429 with Retry-After: 120 is 'rate' with retryAfterMs 120000`; `429 without header gives 900000`; `an HTML page is 'refused'`; `a fetch that throws is 'no-answer'`.
  - `every request goes to cloud.renpho.com over https` (assert on the URL of each call).
  - `bodyCompositionPage returns the decrypted rows`; `classicTables lists the tables of device/count for the user` and retries with `{}`.
  - `no error message contains the password or the token`.
- [ ] **Step 2: Run** `src/renphoCloud.test.ts` — expected: FAIL, module not found.
- [ ] **Step 3: Implement** `renphoCloud.ts` and `renphoFake.ts`. Guard the host the way `googleHealth.ts` guards `HOSTS`; `AbortSignal.timeout(10_000)`.
- [ ] **Step 4: Run** the test file — PASS; run typecheck — clean.
- [ ] **Step 5: Commit** `Renpho cloud protocol client (unofficial API), with a fake cloud for tests`.

### Task 2: Probe script, then the owner's gate

**Files:**
- Create: `server/scripts/renpho-probe.ts`

**Interfaces:**
- Consumes: `createRenphoCloud` from Task 1.
- Produces: a script run as `RENPHO_EMAIL=… RENPHO_PASSWORD=… node --experimental-strip-types scripts/renpho-probe.ts`. It logs in once, reads page 1 of the body-composition store and the classic tables, and prints: login outcome (never the token), counts per store, and for the newest measurement of each store every field name with its value, sorted by name. It writes nothing anywhere.

- [ ] **Step 1: Write the script.** Exit code 1 with the error kind when anything fails.
- [ ] **Step 2: Check it against the fake** by a one-off test in `renphoCloud.test.ts` importing its `probe(cloud, email, password): Promise<string>` function: the output contains `laMuscleMass` and does not contain the password.
- [ ] **Step 3: Commit** `Probe script for a real Renpho account`.
- [ ] **Step 4: STOP — owner's gate.** The owner runs the probe with his own credentials (the agent never types or reads his password) and reports: (a) does login work, (b) the printed field list, (c) did the phone app stay signed in. Record the outcome at the bottom of this plan under "Probe result". If the phone was signed out, stop and ask the owner. If field names differ from the spec, fix the mapping table of Task 3 before building it.

### Task 3: Storage, field mapping and weight priority

**Files:**
- Create: `server/src/bodyMeasures.ts`, `server/src/bodyMeasures.test.ts`
- Modify: `server/src/db.ts` (two tables, exactly as in the spec's Storage section), `server/src/bodyWeight.ts` (`recordBodyWeight`), `server/src/bodyWeight.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const RENPHO = 'renpho';
  export interface BodyMeasure {
    sourceId: string; measuredAt: number; date: string;
    weightKg: number | null; fatPct: number | null; muscleKg: number | null; skeletalMuscleKg: number | null;
    waterPct: number | null; boneKg: number | null; visceral: number | null; bmrKcal: number | null; bodyAge: number | null;
    laMuscleKg: number | null; raMuscleKg: number | null; trunkMuscleKg: number | null; llMuscleKg: number | null; rlMuscleKg: number | null;
    laFatKg: number | null; raFatKg: number | null; trunkFatKg: number | null; llFatKg: number | null; rlFatKg: number | null;
  }
  /** null when the row has no usable id, time or weight */
  export function measureOf(raw: Record<string, unknown>): BodyMeasure | null;
  /** inserts what is new (same user, source, sourceId = already known); returns how many were new */
  export function saveMeasures(db, userId: number, source: string, rows: { measure: BodyMeasure; raw: unknown }[]): number;
  export function knownIds(db, userId: number, source: string, ids: string[]): Set<string>;
  /** the first measurement of each local day, oldest first */
  export function dayMeasures(db, userId: number, range?: { from?: string; to?: string }): BodyMeasure[];
  export function countMeasures(db, userId: number, source: string): number;
  /** removes the measures of a source and the body_weights rows of that source */
  export function deleteMeasures(db, userId: number, source: string): void;
  ```
- `measureOf` rules: number or numeric string accepted, anything else NULL; `timeStamp` seconds (ms when above 1e11); `date` is the local day in the row's `timeZone` when `Intl` knows it, else from `localCreatedAt` when it parses, else UTC. Plausible ranges (outside → NULL): weight 20–400 kg, fat 2–75 %, water 20–85 %, bone 0.5–8 kg, visceral 1–60, bmr 500–6000, body age 5–120, each limb muscle 0.3–40 kg and limb fat 0–40 kg, trunk muscle 5–80 kg, trunk fat 0–80 kg. Settled by the probe: `muscleKg` is `sinew` (15 to 0.9 x weight), `skeletalMuscleKg` is `smmMass` (10 to 0.7 x weight); `muscle` is the skeletal muscle percentage and is not stored in a column. Limb columns come from `{la,ra,t,ll,rl}MuscleMass` and `{la,ra,t,ll,rl}BodyFatMass`. The local day is the date part of `localCreatedAt` (`YYYY-MM-DD hh:mm:ss`) when it parses, else the day of `timeStamp` in `timeZone` when `Intl` knows it (it is an abbreviation such as `CET`), else UTC.
- `recordBodyWeight` priority: rank `manual` 3, `renpho` 2, anything else 1; a write happens only when its rank is at least the stored one. Keep it one SQL statement (a `CASE` on both sources).

- [ ] **Step 1: Write the failing tests.**
  - `bodyMeasures.test.ts`: `a full 8-electrode row maps every column` (invented values, assert each); `a classic row leaves the zones null`; `strings are read as numbers, garbage is null`; `no id, no time or no weight gives null`; `muscle in kg is sinew, never muscle` (sinew 52, muscle 46.1 at 66 kg → 52; sinew missing → null; sinew 70 at 66 kg → null); `a weigh-in at 00:30 local time (localCreatedAt) whose timeStamp is 23:30 UTC the day before belongs to the local day`; `without localCreatedAt the day comes from timeZone CET`; `dayMeasures keeps the first of two measures of a day`; `saveMeasures twice inserts once`; `deleteMeasures removes the renpho weights and leaves manual and google-health ones`.
  - `bodyWeight.test.ts`: `renpho replaces google-health`, `google-health does not replace renpho`, `manual replaces renpho`, `renpho does not replace manual`, existing tests untouched.
- [ ] **Step 2: Run both files** — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run both files and `db.test.ts`** — PASS; typecheck clean.
- [ ] **Step 5: Commit** `Body measures: storage, field mapping, and a priority between weight sources`.

### Task 4: The Renpho link service, its routes and its beat

**Files:**
- Create: `server/src/renpho.ts`, `server/src/renpho.test.ts`
- Modify: `server/src/app.ts` (option `renpho`, routes, beat list at the `beats` line, `renpho: {connected}` beside `googleHealth` in the bootstrap JSON), `server/src/index.ts` (pass `{ box: aiBox }` when the box exists), `server/src/testHelpers.ts` (`setup({ renpho })`)

**Interfaces:**
- Consumes: Task 1 (`createRenphoCloud`, `RenphoError`), Task 3 (`measureOf`, `saveMeasures`, `knownIds`, `countMeasures`, `deleteMeasures`, `dayMeasures`, `RENPHO`), `recordBodyWeight`, `KeyBox`.
- Produces:
  ```ts
  export interface RenphoConfig { box: KeyBox; fetch?: typeof fetch }
  export interface RenphoStatus { available: boolean; connected: boolean; lastSyncAt: number | null; lastError: string | null; measures: number }
  export const SYNC_EVERY_MS = 6 * 3_600_000;
  export function createRenpho(o: { db; config: RenphoConfig; now: () => number }): {
    status(userId): RenphoStatus;
    connect(userId, email: string, password: string): Promise<RenphoStatus>;   // logs in first; nothing is stored when the login fails
    sync(userId): Promise<RenphoStatus>;
    leave(userId, withData: boolean): RenphoStatus;
    tick(nowMs: number): Promise<void>;
  };
  export function renphoRoutes(app: Hono, o: { service: Renpho | null; me: (c: Context) => number }): void;
  ```
- Routes: `GET /api/renpho`, `POST /api/renpho/connect {email, password}` (400 on empty or over 200 characters), `POST /api/renpho/sync`, `DELETE /api/renpho` (`?data=1`). Service absent: `GET` answers `{available:false,…}`, the others 404.
- Import rule: body-composition pages newest first, then each classic table; stop a store at the first page with no unknown id or an empty page; at most 50 pages per store per run. A row whose id is in both stores keeps the body-composition copy. After saving, write the day weight of each touched day through `recordBodyWeight(…, RENPHO)` using `dayMeasures`.
- Session rule: reuse the sealed token; on `token`, log in once with the sealed credentials and retry the call once. On `credentials`: set `login_cipher` and `token_cipher` to NULL, `last_error` "Renpho a refusé l’identifiant ou le mot de passe : reconnecte ta balance." and never try again until `connect`. On `rate`: store `retry_after`, and `sync`/`tick` do nothing before it. Other kinds: `last_error` "Renpho n’a pas répondu. Nouvel essai plus tard." / "Renpho a répondu quelque chose d’inattendu. Nouvel essai plus tard."
- Before anything else in this task, narrow `credentials` in `renphoCloud.ts` (with tests in `renphoCloud.test.ts`): a login answered with code 106, 140, 1004, 1009, 20001, 20004 or 50005 is `credentials`; any other non-101 code is `refused` (a protocol change must show "unexpected answer", never unlink members). The real cloud answers 106 to an unknown e-mail.
- Keep one `RenphoSession` object for a whole import run (the client caches the table list per session object).
- The classic store is oldest first by observation: for a classic table, read every page while a page brings at least one unknown id, starting from the page `floor(known rows of that table / page size) + 1`; never stop at a first page that is already known. An error of the body-composition store does not prevent the classic tables from being read, and the reverse; the first error is what `last_error` shows.
- One import per member at a time (a second call returns the current status). Before each write, re-read that the row still has `login_cipher`; if not, stop without writing.
- `tick`: members with `login_cipher` whose `last_try_at` is older than `SYNC_EVERY_MS`, one after the other.

- [ ] **Step 1: Write the failing tests** in `renpho.test.ts` with `fakeRenpho` and `setup({ renpho })`:
  - `connect imports the whole history and writes the day weights` (3 pages; assert `measures`, a `body_weights` row with source `renpho`).
  - `a wrong password stores nothing and answers 400 with a French message`.
  - `the second sync reuses the token: one login in all`; `a dead token costs exactly one more login`.
  - `a sync stops at the first page already known` (count the page calls).
  - `a changed password: the link is cut, last_error set, and tick never logs in again` (run `tick` three times, count logins).
  - `429: nothing is tried before Retry-After` (advance `now`).
  - `an HTML answer sets last_error and the app still answers GET /api/state`.
  - `leave during an import: nothing is written after it` (the fake's fetch calls `leave` on page 2).
  - `DELETE ?data=1 removes measures and renpho weights; without it they stay`.
  - `no route answer and no captured log line contains the password or the token` (spy `console.log`/`console.error`).
  - `another member reads none of it` (oidc helper of `testHelpers.ts`); `without a key box GET says available false`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement**, following the structure of `createGoogleHealth` (status row, `last_try_at`, French messages as constants).
- [ ] **Step 4: Run `renpho.test.ts`, `app.test.ts`, `googleHealth.test.ts`** — PASS; typecheck clean.
- [ ] **Step 5: Commit** `Renpho link per member: sealed credentials, import, background beat`.

### Task 5: Trends, zones and `GET /api/body`

**Files:**
- Create: `server/src/body.ts`, `server/src/body.test.ts`
- Modify: `server/src/app.ts` (route), `server/src/app.test.ts`

**Interfaces:**
- Consumes: `dayMeasures`, `listBodyWeights`, `bucketRanges` / week helpers of `stats.ts` and `weekly.ts`.
- Produces:
  ```ts
  export type Metric = 'weight' | 'fat' | 'muscle' | 'water' | 'visceral';
  export type Zone = 'arms' | 'trunk' | 'legs';
  export const ZONE_GROUPS: Record<Zone, MuscleGroup[]>;   // arms: biceps, triceps, forearms, shoulders; trunk: chest, back, core; legs: quadriceps, hamstrings, glutes, calves
  export interface DayValue { date: string; value: number }
  /** mean of the day values of the 7 days ending on `date`, null under 3 values */
  export function trendAt(values: DayValue[], date: string): number | null;
  export function trendLine(values: DayValue[], from: string, to: string): DayValue[];   // one point per day that has a trend
  /** last trend minus first trend, null when those two days are under 14 days apart */
  export function changeOf(line: DayValue[]): number | null;
  export interface BodySummary {
    from: string; to: string;
    metrics: Record<Metric, { values: DayValue[]; trend: DayValue[]; latest: number | null; change: number | null }>;
    zones: { zone: Zone; latestKg: number | null; change: number | null; left: number | null; right: number | null;
             weeks: { start: string; muscleKg: number | null; sets: number }[] }[];   // [] when no measure has zones
    uncountedSets: number;      // sets of exercises with no muscle group, in the period
    lastMeasureAt: number | null;
  }
  export function bodySummary(db, userId: number, o: { from?: string | null; to: string }): BodySummary;
  ```
- `weight` values come from `body_weights`; the others from `dayMeasures`. A zone's `muscleKg` for a week is the trend on the week's last day; arms = left + right arm (null if one is null), legs likewise. `full-body` sets count in the three zones. `left`/`right` are the latest day measure's values (null for trunk). `from` absent: from the first value.
- Route: `GET /api/body?from=&to=` → `BodySummary`, member-only, 400 on an invalid date (same checks as `/api/body-weights`).

- [ ] **Step 1: Write the failing tests** in `body.test.ts`: `trendAt` with 2 values → null, with 3 → their mean, ignores values older than 7 days; `changeOf` 13 days apart → null, 14 → the difference; `weight comes from body_weights and shows history from before the scale`; `a classic-only history has zones []`; `full-body sets count in the three zones`; `a member-made exercise with no group is in uncountedSets`; `arms is null when one arm is missing`; `no measure at all: every metric empty, zones [], no throw`. In `app.test.ts`: `GET /api/body is the member's own` and `400 on a bad date`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run `body.test.ts`, `app.test.ts`, `stats.test.ts`** — PASS; typecheck clean.
- [ ] **Step 5: Commit** `Body trends and zones against weekly sets: GET /api/body`.

### Task 6: Settings block "Balance Renpho"

**Files:**
- Create: `client/src/screens/RenphoSection.tsx`, `client/src/renpho.ts`, `client/src/renpho.test.ts`
- Modify: `client/src/api.ts`, `client/src/types.ts`, `client/src/settingsMenu.ts` (+ its test), `client/src/screens/Settings.tsx`

**Interfaces:**
- Consumes: the four `/api/renpho` routes; `RenphoStatus`.
- Produces: `api.renpho()`, `api.renphoConnect(email, password)`, `api.renphoSync()`, `api.renphoLeave(withData)`; a Settings entry "Balance Renpho" placed right after "Google Health"; `renphoStateText(status, now): string` in `renpho.ts` (the one-line state: "Non reliée", "Reliée · dernière lecture il y a 2 h · 41 pesées", the error when there is one).
- Copy fixed by the spec: under the form, "Lien non officiel : il peut cesser de marcher sans prévenir. Ton mot de passe est gardé chiffré sur le serveur." Buttons: "Relier", "Synchroniser", "Délier", "Délier et effacer les mesures" (the last one asks to confirm). The password field is `type="password"`, `autoComplete="off"`, and is emptied after the call whatever the outcome.

- [ ] **Step 1: Write the failing tests** for `renphoStateText` (not available, not linked, linked with count, error wins) and the menu entry order.
- [ ] **Step 2: Run** `npx vitest run src/renpho.test.ts src/settingsMenu.test.ts` — FAIL.
- [ ] **Step 3: Implement**, mirroring `GoogleHealthSection.tsx`.
- [ ] **Step 4: Run** the two files — PASS; typecheck clean.
- [ ] **Step 5: Look at it.** Throwaway server (in-memory database, `createApp` with `fakeRenpho`) + Playwright image; screenshots at 375 px and 1024 px, light and dark: not linked, wrong password, linked. Fix what looks wrong.
- [ ] **Step 6: Commit** `Settings: link a Renpho scale`.

### Task 7: The "Corps" block in Stats

**Files:**
- Create: `client/src/components/BodyBlock.tsx`, `client/src/body.ts`, `client/src/body.test.ts`
- Modify: `client/src/screens/Stats.tsx` (the block replaces `BodyWeightChart`, own stats only), `client/src/api.ts`, `client/src/types.ts`, `client/src/index.css`, `client/src/components/charts.tsx` only if `LineChart` cannot draw dots plus a line (then add an optional `dots?: LinePoint[]` prop)

**Interfaces:**
- Consumes: `GET /api/body` (`BodySummary`), the tab's period (`from`, `to`).
- Produces: `api.body(from, to)`; in `body.ts`: `changeText(metric, change): string` ("+0,4", "−0,6", "=" under half the display step, "" when null), `changeTone(metric, change): 'better' | 'none'` (fat down and muscle up are `better`; weight, water, visceral never judged except visceral down = `better`), `NOT_ENOUGH = 'Pas encore assez de pesées'`.
- Layout: the spec's sketch. Rules: a member with no body measure sees today's weight chart unchanged (same component output as before for weight-only data); key figures appear per metric only when it has a `latest`; chips list only metrics with values; "Par zone" only when `zones.length > 0`; the left/right line only for arms and legs with both values; the "N séries non classées" line only when `uncountedSets > 0`; zone bars use `BarChart`-style marks at the same x scale as the muscle line above them.

- [ ] **Step 1: Write the failing tests** in `body.test.ts` for `changeText` (French decimal comma, real minus sign, "=", null) and `changeTone`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run` (whole client) — PASS; typecheck clean.
- [ ] **Step 5: Look at it.** Same throwaway server, seeded four ways: no measure, weights only, 6 weeks of 4-electrode measures, 4 months of 8-electrode measures with sessions. Screenshots at 375 px and 1024 px, light and dark, for each. Check: nothing overflows at 375 px, no number without its unit, the weight-only case is pixel-comparable to before.
- [ ] **Step 6: Commit** `Stats: a "Corps" block with body trends and zones against training`.

### Task 8: AI context and MCP tool

**Files:**
- Modify: `server/src/ai/context.ts`, `server/src/ai/analysis.ts`, `server/src/ai/analysis.test.ts`, `server/src/mcp.ts`, `server/src/mcp.test.ts`

**Interfaces:**
- Consumes: `bodySummary` over the `HISTORY_WEEKS` window.
- Produces: an optional `body?: { metric: string; latest: number; change: number | null }[]` in the analysis task options, rendered as lines `Body trend over the last 8 weeks - <metric>: <latest> (<change or "not enough weigh-ins to tell">)` for weight, fat %, muscle kg and the three zones, followed once by: `These are impedance estimates smoothed over 7 days: read the direction over weeks, never a single value, and do not draw a conclusion from a change marked as not enough.` Absent when the member has no body measure: the prompt is then byte-identical to today's. MCP tool `get_body_composition { days?: 1..365, default 90 }` → `{ latest, metrics: {metric, latest, change}[], zones }` from `bodySummary`, read-only, French title "Composition corporelle" and description in the style of `get_body_weight`.

- [ ] **Step 1: Write the failing tests:** `the prompt is unchanged without measures` (compare with the current text), `the prompt carries the body lines and the rule with measures`, `get_body_composition answers the token's member only`, `days out of range is refused`.
- [ ] **Step 2: Run** `src/ai/analysis.test.ts src/mcp.test.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `src/ai/*.test.ts src/mcp.test.ts` — PASS; typecheck clean.
- [ ] **Step 5: Commit** `Body trends in the AI analysis and in an MCP tool`.

### Task 9: Public pages, README, whole-branch verification

**Files:**
- Modify: `client/public/privacy.html`, `README.md`

- [ ] **Step 1: `privacy.html`:** a "Balance Renpho" section after "Google Health": what is read (the measurements of your own profile), what is kept (the measurements; e-mail and password encrypted on the server), that nobody else sees them, that the link is unofficial, how to delete (Réglages → Balance Renpho → Délier et effacer les mesures). Add body composition to the list of data at the top.
- [ ] **Step 2: `README.md`:** one feature line after "Body weight"; in the `SECRET_KEY` row, add the Renpho link to what it seals. Follow the `open-source-readme` skill; change nothing else.
- [ ] **Step 3: Verify everything:** all server test files (node part), whole client Vitest, `npm run typecheck`, `npm run build`, then `docker build .`. All green.
- [ ] **Step 4: Search the diff** for the fixture e-mail and password strings outside test files, and for any `console.` call in `renpho.ts` / `renphoCloud.ts` that prints a variable: none.
- [ ] **Step 5: Commit** `Privacy page and README: the Renpho link`. Do not push: the owner decides when, outside a workout.

---

## Probe result

Run by the owner on 2026-12-26 against a MorphoScan Nova account created in Europe.

- Login works with `areaCode: 'US'`, `platform: web`, appVersion 7.0.0, once `deviceTypes` is not empty (an empty list gives HTTP 500).
- The body-composition store holds the measurements; the account's classic table exists and is empty.
- Field names are the spec's: `{la,ra,t,ll,rl}MuscleMass`, `{la,ra,t,ll,rl}BodyFatMass` in kg, `smmMass`, `sinewRatio`, `bodyScore`, `whr`, `visfat`, `bodyage`, `bmr`, `bone`, `water`, `bodyfat`, `weight`.
- `sinew` is the muscle mass in kg (`sinewRatio` is its share of the weight); `muscle` is the skeletal muscle percentage (`smmMass` over the weight).
- `timeStamp` is in seconds; `timeZone` is an abbreviation (`CET`); `localCreatedAt` is `YYYY-MM-DD hh:mm:ss` local time.
- The row also carries personal fields (`birthday`, `height`, `gender`, `mac`): they stay in `raw` only and must never leave the server.
- The phone app was signed out by the logins of the probe, despite `platform: web`. A second test settled it: once the phone app signs in again, the session opened by the server is refused with code 403. Renpho keeps one session per account, whatever the `platform` sent.

## Changes made after the final review (2026-12-26)

- `visceral` is read from `visfat`.
- `raw` is stored without `birthday`, `height`, `gender`, `mac`, `measureAge` and any key matching name, email or phone.
- Logins are kept as rare as possible: a stored token is used until the cloud refuses it, whatever its `expAt`; the background beat logs in again at most once per 24 hours and a manual sync not within 1 hour of the last login (`renpho.last_login_at`); at most one login attempt per import run; a 403 is "token dead" again, since it is what a real account answers when its session was replaced.
- `renpho.classic_rows` (JSON, table name to rows read) supports the paging of the classic tables.
- Known and left as is: left / right figures are the latest measurement, not a trend; after "Délier et effacer les mesures", days where Renpho had outranked Google Health have no weight until Google Health imports them again, and AI reports already stored may still quote body trends; a classic copy saved while the body-composition store was failing is not replaced by the body-composition copy that arrives later.
