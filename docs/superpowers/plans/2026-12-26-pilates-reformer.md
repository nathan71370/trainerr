# Pilates on a Reformer, and an Exercise Bike — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A member ticks a Pilates reformer (with or without its box) and an exercise bike, finds 45 reformer exercises and one bike exercise in the library with their animated figures, asks the AI for a Pilates-only programme, and follows a flowing session loaded in springs, while nothing changes for the members who only do strength.

**Architecture:** Every exercise gets a discipline (`strength`, `pilates`, `cardio`) and a load kind (`kg`, `springs`, `none`); both live on the catalogue entry and are synced into `exercises`. Springs are their own nullable columns beside the kilogram ones, so every existing kilogram computation keeps ignoring them by construction. The discipline is a filter (library, picker, AI form) and a switch (advice, records, Garmin, AI analysis); sessions, run screen, feed, XP and figures are reused.

**Tech Stack:** Node 26, Hono, `node:sqlite`, React 19, Vite, Vitest (client), `node --test` (server), Inkrr components already in the app. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-26-pilates-reformer-design.md` — binding; read it first, this plan argues from it.

## Global Constraints

- Repository `/home/debian/Project/frontend/trainerr`, local branch `next`. **Nothing is pushed.**
- Public repository: nothing personal anywhere (no names, no real data) in code, tests, fixtures, screenshots' seed data, commit messages. Fixtures are invented values.
- Interface text in French; code, comments and commits in English. Follow the house style of the neighbouring files (comment style, naming, French user messages as constants).
- Phone first: every screen is checked at 375 px, then tablet (1024 px), light and dark.
- Inkrr design system components and tokens already used in the app; no new dependency; `node_modules` is installed, do not `npm install`.
- LTS versions untouched (Node 26, the Docker base images, every `package.json` version).
- Never touch `SECRET_KEY` handling. `AUTH_MODE=none` must keep working.
- Schema in `server/src/db.ts` (`CREATE TABLE` text **and** an `ALTER TABLE … ADD COLUMN` guarded by `PRAGMA table_info` in `migrateSchema`, like `superset`); data changes in `server/src/migrations.ts` (this plan needs none).
- Catalogue slugs never change once committed. Catalogue tests stay: at least 150 entries, an `anim` on every entry, the figure list identical on client and server, the geometric checks on every figure (no new name in `PROPORTION_EXEMPT` / `STRETCH_EXEMPT`).
- Anti-goals of the spec, verbatim:
  - **Strength logic applied to Pilates.** No "add a spring" advice, no personal record on springs, no "last set to failure". On a reformer fewer springs is often harder: the app must never suggest that more is better.
  - **Springs counted as kilograms** anywhere: volume, feed, weekly summary, AI analysis, Garmin.
  - **Any change for the members who only do strength.** Their library, picker, programme form, run screen and stats look and behave exactly as today unless they tick a new machine.
  - **An exercise without its figure.** Every catalogue entry keeps its own animated figure (existing rule, enforced by a test).
- `MAX_SPRINGS = 5`, one constant on each side (`server/src/catalog/types.ts`, `client/src/types.ts`); a client test checks they match.
- Commands (the host has Node 20 and no browser: always Docker, from the repository root):
  - Server test file: `docker run --rm -v "$PWD":/app -w /app/server node:26-bookworm-slim node --test --experimental-strip-types src/<file>.test.ts`
  - All server node tests: same with `src/*.test.ts src/catalog/*.test.ts src/ai/*.test.ts`. **Never run `npm test` in `server`** (its python step fails in this image).
  - Client: `docker run --rm -v "$PWD":/app -w /app/client node:26-bookworm-slim npx vitest run [file]`
  - Typecheck: `docker run --rm -v "$PWD":/app -w /app node:26-bookworm-slim npm run typecheck`
- Looking at a screen: a throwaway server outside the repo (`createApp` on an in-memory database, client built to a scratch `dist`) in `node:26-bookworm-slim`, shot by `mcr.microsoft.com/playwright:v1.56.0-noble` (the `playwright` package installed in a scratch folder, never in the repo), `deviceScaleFactor: 2`, viewports 375x800 and 1024x768, `colorScheme` light and dark. Harness in `.superpowers/sdd/2026-12-26-pilates-reformer/tools/`, shots in `.superpowers/sdd/2026-12-26-pilates-reformer/shots/task-N/`. That folder is untracked: never `git add` it.
- Every task: tests first (see them fail), implement, run the covering test files, then the whole server node tests, the whole client Vitest and typecheck once, then **one commit** of the task's files only (`git add <paths>`, never `-A`): `git -c user.email=nathan71370@users.noreply.github.com commit -m "<message of the task>"`, the message ending with a blank line then `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.

## Review Focus

1. An older cached client, or a run kept in `localStorage` from before, sends items and sets without `springs`, or with `weight` on a springs exercise, or `springs` on a kilogram one: saved with NULL in the field that does not apply, never a 400, never kilograms on a springs set. → Task 3.
2. Rest 0 everywhere a rest could be: on the last set of the session, after a superset pair, on every item of a workout (a session with no rest screen at all): the session ends cleanly, each set keeps its `doneAt`, the bar of marks advances. → Task 3.
3. A member unticks the reformer while workouts hold Pilates items, or while a run is on one: the workout still opens, edits, runs and saves; only the picker and the AI form stop offering Pilates. → Tasks 10 and 12.
4. Replacing an exercise during a run across load kinds (a springs exercise by a kilogram or bodyweight one, and back): the stepper changes kind, the saved set carries the field of the exercise really done. → Task 12.
5. A session mixing strength and Pilates: the feed volume counts the kilogram sets only, records count strength only, Garmin receives the strength sets only and compares its answer with that filtered count. → Tasks 13 and 15.

---

## Decisions the spec left to the builder

- **Catalogue fields are optional**: `discipline?`, `load?`, `defaultSprings?` on `CatalogEntry`; absent means `strength` and "from `weighted`", so the 150 existing entries are not edited. Pilates and cardio entries have `weighted: false`, `garmin: null`.
- **`exercises.load_kind` is NULL on a member's own exercise** and read as `weighted ? 'kg' : 'none'`; no data migration.
- **`defaultSprings` has no column**: the server reads it from the code catalogue by slug when it serialises an exercise.
- **No new part kind**: the carriage and the box are `line` parts whose ends are `{ per: [a, b] }` anchors (one point per pose), built by helpers; `core.ts` and the renderer do not change.
- **The shoulder rests move with the carriage** (see Questions 1).
- **File split**: `server/src/catalog/entries/pilates.ts` + `cardio.ts`, `client/src/anim/sets/pilates.ts` + `cardio.ts`; scenes and reformer part helpers in `client/src/anim/scenes.ts`.
- **Springs of the short box series default to 4** (the carriage must not move); every other default is in the table below.
- **Discipline chips list only the disciplines the member can do**, and the chosen one is remembered per device (`localStorage` key `trainerr.discipline`), `strength` by default.
- **The editor's defaults for a new item**: springs exercise 1 × 6–10, rest "Enchaîner", springs = the entry's default; the bike 1 × 20 min, general rest; a timed springs exercise 1 × 60 s.
- **A set line with different springs per set** writes each set in full, separated by commas.
- **Pilates programme answer**: each item carries `springs` and `rest` (0, or 10 to 600); the strength schema and prompt are untouched.
- **The coach's brief** is written in Task 14.

## The repertoire (decided; slugs are final)

All entries: `discipline: 'pilates'`, `load: 'springs'`, `weighted: false`, `garmin: null`, `anim` = the slug, equipment `['reformer']`, plus `'reformer-box'` where Box = yes. `muscles` (French free text) and `notes` are the implementer's: **notes in French, 60 characters or more, same voice as the existing entries** (second person singular, set-up then movement then the one fault to avoid). Order in the files = order of this table, each task appending its rows.

| Slug | French name | Group | Box | Mode | Springs | Unilateral | Task |
|---|---|---|---|---|---|---|---|
| `reformer-footwork-heels` | Footwork talons | quadriceps | no | reps | 3 | no | 4 |
| `reformer-pulling-straps` | Pulling straps | back | yes | reps | 1 | no | 4 |
| `reformer-footwork-toes` | Footwork pointes de pieds | quadriceps | no | reps | 3 | no | 5 |
| `reformer-footwork-v` | Footwork en V Pilates | quadriceps | no | reps | 3 | no | 5 |
| `reformer-footwork-wide` | Footwork pieds écartés | glutes | no | reps | 3 | no | 5 |
| `reformer-footwork-single-leg` | Footwork sur une jambe | quadriceps | no | reps | 2 | yes | 5 |
| `reformer-calf-raises` | Montées de mollets au reformer | calves | no | reps | 3 | no | 5 |
| `reformer-bridge` | Pont sur la barre du reformer | glutes | no | reps | 3 | no | 5 |
| `reformer-single-leg-bridge` | Pont sur une jambe au reformer | glutes | no | reps | 2 | yes | 5 |
| `reformer-frog` | Grenouille | glutes | no | reps | 2 | no | 6 |
| `reformer-leg-circles` | Cercles de jambes dans les sangles | core | no | reps | 2 | no | 6 |
| `reformer-leg-lowers` | Descentes de jambes dans les sangles | hamstrings | no | reps | 2 | no | 6 |
| `reformer-short-spine` | Short spine | core | no | reps | 2 | no | 6 |
| `reformer-hundred` | Le hundred | core | no | time | 2 | no | 6 |
| `reformer-coordination` | Coordination | core | no | reps | 2 | no | 6 |
| `reformer-supine-arm-pulls` | Tirage des bras allongé | back | no | reps | 2 | no | 6 |
| `reformer-supine-arm-circles` | Cercles de bras allongé | shoulders | no | reps | 1 | no | 6 |
| `reformer-rowing-front` | Rowing de face | shoulders | no | reps | 1 | no | 7 |
| `reformer-rowing-back` | Rowing de dos | back | no | reps | 1 | no | 7 |
| `reformer-chest-expansion` | Chest expansion à genoux | back | no | reps | 1 | no | 7 |
| `reformer-biceps-curl` | Curl biceps aux sangles | biceps | no | reps | 1 | no | 7 |
| `reformer-triceps-press` | Extension triceps aux sangles | triceps | no | reps | 1 | no | 7 |
| `reformer-hug-a-tree` | Hug a tree | chest | no | reps | 1 | no | 7 |
| `reformer-side-arm-pull` | Tirage latéral d’un bras à genoux | shoulders | no | reps | 1 | yes | 7 |
| `reformer-stomach-massage-round` | Stomach massage dos rond | core | no | reps | 3 | no | 7 |
| `reformer-stomach-massage-flat` | Stomach massage dos plat | core | no | reps | 3 | no | 7 |
| `reformer-mermaid` | Sirène | core | no | reps | 1 | yes | 7 |
| `reformer-teaser` | Teaser | core | no | reps | 1 | no | 7 |
| `reformer-t-pull` | Tirage en T | back | yes | reps | 1 | no | 8 |
| `reformer-swan` | Cygne sur le box | back | yes | reps | 1 | no | 8 |
| `reformer-backstroke` | Backstroke | core | yes | reps | 2 | no | 8 |
| `reformer-short-box-round-back` | Short box dos rond | core | yes | reps | 4 | no | 8 |
| `reformer-short-box-flat-back` | Short box dos plat | core | yes | reps | 4 | no | 8 |
| `reformer-short-box-side-reach` | Short box inclinaison latérale | core | yes | reps | 4 | yes | 8 |
| `reformer-hamstring-curl` | Leg curl sur le box | hamstrings | yes | reps | 1 | no | 8 |
| `reformer-long-stretch` | Long stretch | core | no | reps | 2 | no | 9 |
| `reformer-down-stretch` | Down stretch | back | no | reps | 2 | no | 9 |
| `reformer-up-stretch` | Up stretch | core | no | reps | 2 | no | 9 |
| `reformer-elephant` | Éléphant | hamstrings | no | reps | 2 | no | 9 |
| `reformer-knee-stretches-round` | Knee stretches dos rond | core | no | reps | 2 | no | 9 |
| `reformer-knee-stretches-arched` | Knee stretches dos cambré | core | no | reps | 2 | no | 9 |
| `reformer-scooter` | Scooter | glutes | no | reps | 2 | yes | 9 |
| `reformer-side-splits` | Grand écart latéral debout | glutes | no | reps | 1 | no | 9 |
| `reformer-lunge` | Fente sur le reformer | quadriceps | no | reps | 1 | yes | 9 |
| `reformer-side-lying-leg-press` | Presse jambe allongé sur le côté | glutes | no | reps | 2 | yes | 9 |

Cardio (Task 4): `exercise-bike`, "Vélo d’appartement", group `quadriceps`, equipment `['exercise-bike']`, mode `time`, `discipline: 'cardio'`, `load: 'none'`, `weighted: false`, `unilateral: false`, `garmin: null`.

---

### Task 1: Discipline and load kind on every exercise

**Files:**
- Modify: `server/src/catalog/types.ts`, `server/src/catalog/index.ts` (`validateCatalog`), `server/src/catalog/sync.ts` (`CatalogRow`, `valuesOf`, the three statements of `syncCatalog`), `server/src/db.ts` (`ExerciseRow`, `CREATE TABLE exercises` near line 78, `migrateSchema`), `server/src/app.ts` (`exerciseJson`, line 83), `server/src/ai/programme.ts` (`allowedCatalogue`), `client/src/types.ts` (`Exercise`), `client/src/ai.ts` (`draftProgram`, line 163)
- Create: `server/src/ai/testdata/programme-strength-gym.json`, `server/src/ai/testdata/analysis-strength-gym.json`
- Test: `server/src/catalog/catalog.test.ts`, `server/src/catalog/sync.test.ts`, `server/src/db.test.ts`, `server/src/app.test.ts`, `server/src/ai/programme.test.ts`, `server/src/ai/analysis.test.ts`, `client/src/library.test.ts`

**Interfaces:**
- Produces (server, `catalog/types.ts`):
  ```ts
  export const DISCIPLINES = ['strength', 'pilates', 'cardio'] as const;
  export type Discipline = (typeof DISCIPLINES)[number];
  export const LOAD_KINDS = ['kg', 'springs', 'none'] as const;
  export type LoadKind = (typeof LOAD_KINDS)[number];
  export const MAX_SPRINGS = 5;
  // CatalogEntry gains: discipline?: Discipline; load?: LoadKind; defaultSprings?: number;
  export const disciplineOf = (e: Pick<CatalogEntry, 'discipline'>): Discipline;      // absent → 'strength'
  export const loadOf = (e: Pick<CatalogEntry, 'load' | 'weighted'>): LoadKind;        // absent → weighted ? 'kg' : 'none'
  ```
- Columns: `exercises.discipline TEXT NOT NULL DEFAULT 'strength'`, `exercises.load_kind TEXT` (NULL on a member's own exercise). `ExerciseRow` gains `discipline: string; load_kind: string | null`. The sync writes both for every entry.
- `exerciseJson` gains `discipline`, `load` (`load_kind ?? (weighted ? 'kg' : 'none')`) and `defaultSprings` (`number | null`, from the code catalogue by slug).
- `allowedCatalogue(profile: EquipmentProfile, discipline: Discipline = 'strength'): CatalogEntry[]` — also filters on `disciplineOf(e) === discipline`.
- Client `types.ts`: `DISCIPLINES`, `Discipline`, `LoadKind`, `MAX_SPRINGS`; `Exercise` gains `discipline: Discipline; load: LoadKind; defaultSprings: number | null`.
- New rules of `validateCatalog` (one problem line each): unknown discipline; unknown load; `load 'kg'` if and only if `weighted`; `defaultSprings` an integer 0 to 5 when the load is `springs`, absent otherwise; `pilates` needs load `springs`; `cardio` needs mode `time` and load `none`; `strength` never has load `springs`; a non-strength entry has `garmin: null`.

- [ ] **Step 1: Freeze today's prompts before touching code.** With a one-off script (not committed), write `{ system, user, schema }` of `programmeTask({ goal: 'muscle', level: 'beginner', sessionsPerWeek: 3, minutes: 45, equipment: { mode: 'gym' }, notes: '' }, null)` to `programme-strength-gym.json`, and of `analysisTask(FIXED)` to `analysis-strength-gym.json`, `FIXED` being an input written in `analysis.test.ts` (profile `{ mode: 'gym' }`, one workout with `pullup` and `barbell-bench-press`, two weeks of history, their detail, `today: '2026-11-06'`).
- [ ] **Step 2: Write the failing tests.**
  - `catalog.test.ts`: `every existing entry is strength, loaded in kg when weighted, else none` (`disciplineOf`/`loadOf` over `CATALOG`); `validateCatalog reports the discipline and load problems` (one `hasProblem` per rule above, e.g. `entry({ discipline: 'pilates', load: 'springs' })` → `/defaultSprings/i`, `entry({ discipline: 'pilates', load: 'springs', defaultSprings: 6 })`, `entry({ weighted: true, load: 'none' })`, `entry({ discipline: 'cardio', mode: 'reps', load: 'none' })`, `entry({ discipline: 'pilates', load: 'springs', defaultSprings: 2, garmin: ['CORE', null] })`).
  - `sync.test.ts`: `discipline and load are synced` (a list with a strength weighted entry and `{ discipline: 'pilates', load: 'springs', defaultSprings: 2 }`: rows read `strength/kg` and `pilates/springs`; changing the discipline in code updates the row in place, same id).
  - `db.test.ts`: `an old database gains exercises.discipline and load_kind` (create the table without them, `openDb`, a member's own row reads `discipline = 'strength'`, `load_kind IS NULL`).
  - `app.test.ts`: `GET /api/bootstrap gives each exercise its discipline, load and default springs` (`pullup`: `strength`, `none`, `null`; a weighted built-in: `kg`; a member's own weighted exercise: `strength`, `kg`, `null`).
  - `programme.test.ts` / `analysis.test.ts`: `the strength request is byte-identical to the one before Pilates` (`assert.deepEqual` of the task against the JSON file).
  - `library.test.ts`: `DISCIPLINES` and `MAX_SPRINGS` equal the server's.
- [ ] **Step 3: Run** the seven files — FAIL (missing exports).
- [ ] **Step 4: Implement.** Fix the `Exercise` fixtures the typecheck points at (`discipline: 'strength'`, `load`, `defaultSprings: null`).
- [ ] **Step 5: Run** the files, then everything, typecheck — PASS.
- [ ] **Step 6: Commit** `Exercises carry a discipline and a load kind`.

### Task 2: Reformer, box and bike as equipment; the gym keeps them as extras

**Files:**
- Modify: `server/src/catalog/types.ts` (`EQUIPMENT`), `server/src/equipment.ts`, `server/src/catalog/index.ts` (one rule), `server/src/ai/programme.ts` and `server/src/ai/analysis.ts` (`equipmentText`), `client/src/types.ts`, `client/src/equipment.ts`, `client/src/library.ts`, `client/src/components/ExerciseFilter.tsx` (`initialFilter` only)
- Test: `server/src/equipment.test.ts`, `server/src/catalog/catalog.test.ts`, `server/src/app.test.ts`, `client/src/equipment.test.ts`, `client/src/library.test.ts`

**Interfaces:**
- Consumes: `Discipline`, `disciplineOf` (Task 1).
- Produces (same on both sides):
  ```ts
  EQUIPMENT = [ …the 14 of today…, 'reformer', 'reformer-box', 'exercise-bike' ]   // appended, order kept
  export const GYM_EXTRAS = ['reformer', 'reformer-box', 'exercise-bike'] as const;
  export type EquipmentProfile = { mode: 'gym'; extras?: Equipment[] } | { mode: 'home'; items: Equipment[] };
  export function available(equipment: Equipment[], profile: EquipmentProfile | null): boolean;
  ```
  `available`: no profile or gym → every tag that is not a `GYM_EXTRAS`, plus the profile's `extras`; home unchanged. `parseProfile`: `extras` absent or `[]` → exactly `{ mode: 'gym' }` (no key); otherwise an array of `GYM_EXTRAS` values, deduplicated, in `GYM_EXTRAS` order; anything else in it → `undefined`.
- Client `library.ts`: `EQUIPMENT_LABELS` gains exactly `reformer: 'Reformer Pilates'`, `'reformer-box': 'Box de reformer'`, `'exercise-bike': 'Vélo d’appartement'`; `DISCIPLINE_LABELS: Record<Discipline, string> = { strength: 'Musculation', pilates: 'Pilates', cardio: 'Cardio' }`; `LibraryFilter` gains `discipline: Discipline`; `disciplinesFor(all: Exercise[], profile: EquipmentProfile | null): Discipline[]` (in `DISCIPLINES` order, `strength` always, another one when at least one of its exercises is `available`); `filterExercises` drops what is not of `f.discipline`. `initialFilter` sets `discipline: 'strength'`.
- `validateCatalog`: a `pilates` entry lists `reformer` in its equipment.
- `equipmentText`: gym with extras reads `a full gym, plus: reformer, exercise-bike`; without extras it stays `a full gym`.

- [ ] **Step 1: Write the failing tests.**
  - `equipment.test.ts` (both sides): `the gym does not include the reformer, the box or the bike` (`available(['reformer'], { mode: 'gym' }) === false`, same with `null`, `available(['machine'], { mode: 'gym' }) === true`); `gym plus the tick` (`{ mode: 'gym', extras: ['reformer'] }` → `['reformer']` true, `['reformer', 'reformer-box']` false); `home checklist` (`{ mode: 'home', items: ['reformer', 'reformer-box'] }` → both true, `['exercise-bike']` false). Server only: `parseProfile({ mode: 'gym', extras: [] })` deep-equals `{ mode: 'gym' }`; `extras: ['exercise-bike', 'reformer', 'reformer']` → `['reformer', 'exercise-bike']`; `extras: ['barbell']`, `extras: 'reformer'`, `extras: [3]` → `undefined`; `readProfile('{"mode":"gym"}')` still `{ mode: 'gym' }`.
  - `app.test.ts`: `PUT /api/settings keeps gym extras and refuses others` (200 then bootstrap shows the extras; `extras: ['bench']` → 400).
  - `catalog.test.ts`: `a Pilates entry without the reformer is a problem`.
  - `library.test.ts`: the three labels verbatim; `filterExercises keeps one discipline` (a list with one fake Pilates exercise on `['reformer']`: absent with `discipline: 'strength'`, alone with `'pilates'`); `disciplinesFor` gives `['strength']` for `null`, for `{ mode: 'gym' }` and for a home profile without the reformer, `['strength', 'pilates']` with `{ mode: 'gym', extras: ['reformer'] }`; a member's own exercise (no tags) is strength.
  - The frozen-prompt tests of Task 1 stay green (the gym text is unchanged).
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.** The home checklist of `EquipmentChoice.tsx` shows the three ticks by itself (it maps `EQUIPMENT`); do not touch that component here.
- [ ] **Step 4: Run** everything, typecheck — PASS.
- [ ] **Step 5: Commit** `Equipment: Pilates reformer, its box and an exercise bike; the gym profile takes them as extras`.

### Task 3: Springs on items and sets; a rest of 0

**Files:**
- Modify: `server/src/db.ts` (`workout_items` near line 106, `session_sets` near line 169, `migrateSchema`, `WorkoutItemRow`), `server/src/programme.ts` (`ItemInput`, `parseItems`, `replaceItems`, `NewWorkout`, `appendWorkouts`), `server/src/app.ts` (`itemJson` line 109, `lastPerf` line 165 and the bootstrap loop line 280, `POST /api/sessions` line 548, `GET /api/sessions/:id` line 616, `PUT /api/sessions/:id/sets` line 634, the programme copy line 855), `server/src/ai/analysis.ts` (`editItems` only), `client/src/types.ts`, `client/src/runner.ts`
- Test: `server/src/db.test.ts`, `server/src/app.test.ts`, `server/src/ai/analysis.test.ts`, `client/src/runner.test.ts`

**Interfaces:**
- Consumes: `MAX_SPRINGS`, `exercises.load_kind` (Task 1).
- Produces:
  - Columns `workout_items.springs INTEGER`, `session_sets.springs INTEGER` (both nullable, no default).
  - `ItemInput.springs?: number | null`; `NewWorkout['items'][number].springs?: number | null`; item JSON `springs: number | null`; set JSON (session detail, `lastPerformance`) `springs: number | null`.
  - `parseItems`: `restSeconds` is `null`, `0`, or 10 to 600, message `'repos entre 10 et 600 s, ou 0 pour enchaîner'`; `springs` not null and not an integer 0 to 5 → `'ressorts entre 0 et 5'`; on an exercise not loaded in springs `springs` is stored NULL; on one loaded in springs `weight` and `implement` are stored NULL.
  - `POST /api/sessions`: a set of a springs exercise keeps `springs` (integer 0 to 5, else NULL) and has `weight` NULL; any other set has `springs` NULL. `PUT /api/sessions/:id/sets`: `springs` accepted on sets whose exercise is loaded in springs (out of range → 400 `'ressorts entre 0 et 5'`), ignored elsewhere.
  - The copy of a programme and `editItems` carry `springs` through.
  - Client: `WorkoutItem.springs?: number | null`, `PerformedSet.springs?: number | null`, `SessionSet.springs: number | null`, `Step.springs: number | null` (the item's on the planned exercise, `null` on a replacement);
    ```ts
    /** the last set done of that exercise (this run, then last time), else the planned springs, else the entry's default, else 0 */
    export function startSprings(step: Pick<Step, 'springs'>, exercise: Pick<Exercise, 'defaultSprings'>, previousInRun: PerformedSet[], last: { sets: PerformedSet[] } | undefined): number;
    ```
    `completeSet`: when the rest that applies is 0, the next step opens in phase `work` with `restEndsAt: null` (the `chain` path is untouched; after a superset pair a rest of 0 does the same).
  - `PUT /api/settings` is not touched: the general rest stays 10 to 600.

- [ ] **Step 1: Write the failing tests.** `SPRINGS_ID` below is a built-in row made for the test by `syncCatalog(db, [...CATALOG, pilatesTestEntry])` or a direct `UPDATE exercises SET load_kind = 'springs', discipline = 'pilates'` on a seeded row.
  - `db.test.ts`: `an old database gains workout_items.springs and session_sets.springs`.
  - `app.test.ts`: `springs range on an item` (0 and 5 saved and read back; `6`, `-1`, `2.5` → 400 `ressorts entre 0 et 5`); `springs on a kilogram exercise are dropped, a weight on a springs exercise is dropped`; `a rest of 0 is accepted on an item` (read back `restSeconds: 0`; `5` → 400); `the general rest refuses 0` (`PUT /api/settings { restSeconds: 0 }` → 400 `repos entre 10 et 600 s`); `springs are saved on the set and come back as the last performance` (post a session, `GET /api/sessions/:id` → `springs: 3, weight: null`, bootstrap `lastPerformance[id].sets[0].springs === 3`); `a set posted without springs by an older client is saved` (201, `springs: null`); `correcting a session can change the springs`; `a copied programme keeps springs and a rest of 0`.
  - `analysis.test.ts`: `applying a "sets" suggestion keeps the springs of the item`.
  - `runner.test.ts`: `a step whose rest is 0 goes straight to the next one` (`completeSet(...)` → `phase === 'work'`, `stepIndex` + 1, `restEndsAt === null`, the logged set has `doneAt`); `rest 0 on the last set ends the session`; `after a superset pair with rest 0 the next round opens at once`; `a general rest is still a rest` (item rest `null`, general 90 → `phase === 'rest'`); `a whole workout at rest 0 never enters the rest phase`; `startSprings` (previous set of the run 4 → 4; last time 2 → 2; planned 1 → 1; default 3 → 3; nothing → 0; a stored 9 is clamped to 5).
- [ ] **Step 2: Run** the four files — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** everything, typecheck — PASS.
- [ ] **Step 5: Commit** `Springs on workout items and sets; an item may have no rest`.

### Task 4: The reformer and the bike drawn, with three reference figures

**Files:**
- Create: `server/src/catalog/entries/pilates.ts` (`PILATES_ENTRIES`), `server/src/catalog/entries/cardio.ts` (`CARDIO_ENTRIES`), `client/src/anim/sets/pilates.ts` (`PILATES_ANIMS`), `client/src/anim/sets/cardio.ts` (`CARDIO_ANIMS`)
- Modify: `server/src/catalog/index.ts` (`CATALOG`: the two lists appended, in that order), `server/src/catalog/anims.ts` (sections `// pilates` and `// cardio` at the end), `client/src/anim/scenes.ts` (new section), `client/src/anim/catalog.ts` (`ANIM_SETS`: `pilates`, `cardio` after `'full-body'`), `client/src/anim/catalog.test.ts`
- Test: `client/src/anim/catalog.test.ts`, `server/src/catalog/catalog.test.ts`

**Interfaces:**
- Consumes: Tasks 1 and 2 (entry fields, equipment tags).
- Produces, in `scenes.ts` (side view, the figure looks to the left, so the footbar is on the left and the risers on the right):
  ```ts
  /** static: floor, frame, footbar, risers */
  export const REFORMER: SceneEl[];
  export const REFORMER_FOOTBAR: Pt;     // where feet or hands press
  export const REFORMER_RISER: Pt;       // where the straps leave the frame
  export const REFORMER_DECK_Y: number;  // top of the carriage: a lying body rests on it
  /** the carriage (deck and shoulder rests), its head end at x = a in pose A and x = b in pose B; a === b: it does not move */
  export function carriage(a: number, b: number): Part[];
  /** the box on the carriage, along it ('long') or across it ('short'); same a and b as the carriage */
  export function reformerBox(a: number, b: number, way: 'long' | 'short'): Part[];
  /** a strap from the riser to a hand or a foot */
  export function strap(to: Joint): Part;
  /** what a part made by the three helpers above is; undefined for any other part */
  export function reformerRole(p: Part): 'carriage' | 'box' | 'strap' | undefined;
  export const BIKE: SceneEl[];          // floor, frame, saddle, handlebar, flywheel
  export const BIKE_SADDLE: Pt; export const BIKE_HANDLEBAR: Pt; export const BIKE_CRANK: Pt; export const BIKE_PEDAL_R: number;
  ```
  The helpers build `line` parts with `{ per: [a, b] }` anchors and a `cable` part: nothing is added to `core.ts` or `ExerciseAnim.tsx`. `reformerRole` uses a module `WeakMap` filled by the helpers. The existing `BOX` scene (a plyo box) keeps its name.
- Entries and figures of this task: `reformer-footwork-heels`, `reformer-pulling-straps`, `exercise-bike` (values in the table). Figure `label` = the French name; `slug` = the entry's.
- The rule "a figure sits in the set of its muscle group" of `catalog.test.ts` (last test of the file) becomes: set `pilates` holds the figures of the `pilates` entries, set `cardio` those of the `cardio` entries, every other set those of the `strength` entries of its group.
- Harness left for Tasks 5 to 9 in `.superpowers/sdd/2026-12-26-pilates-reformer/tools/`: `figure-sheet` — given slugs, one HTML page showing each figure still at frame 0 and frame 1 and animated, at 44 px, 120 px and 300 px, with the app's `client/src/index.css`, shot in light and dark; with a `README.md` giving the exact commands.

- [ ] **Step 1: Write the failing tests.**
  - `catalog.test.ts` (server): a table `PILATES_EXPECTED: [slug, group, box: boolean, mode, defaultSprings, unilateral][]` with the two rows of this task and `every listed Pilates entry has its values` (group, equipment exactly `['reformer']` or `['reformer', 'reformer-box']`, mode, `defaultSprings`, `unilateral`, `discipline 'pilates'`, `load 'springs'`, `weighted false`, `garmin null`, `anim === slug`); `the Pilates entries are exactly the listed ones, in order`; `the bike is the one cardio entry` (slug `exercise-bike`, name `Vélo d’appartement`, group `quadriceps`, equipment `['exercise-bike']`, mode `time`, load `none`).
  - `catalog.test.ts` (client), `describe('reformer and bike')`: `every Pilates figure stands on the reformer` (`scene` is `REFORMER`, at least one part with role `carriage`; `view` is `side` for every figure but `reformer-side-splits`); `a figure has the box if and only if its entry needs it`; `no two Pilates figures are the same drawing` (`JSON.stringify({ view, poses, props, parts })` unique); `footwork: the feet stay on the footbar and the carriage carries the hips` (`ftL` equal in both poses and within 3 px of `REFORMER_FOOTBAR`; hip moves by more than 20 px in x and at most 2 px in y; each carriage shape moves by the hip's dx ± 1); `pulling straps: prone on the long box, a strap in each drawn hand, the hands travel towards the hips` (hip above `REFORMER_DECK_Y` by the box height; a `strap` part to `haL`; `|haL.x − hip.x|` smaller in pose B by more than 20 px; the carriage moves towards the risers); `the bike: seated, hands on the handlebar, the feet turn around the crank` (hip within 4 px of `BIKE_SADDLE` and `haL` within 4 px of `BIKE_HANDLEBAR` in both poses; `ftL` and `ftR` each at `BIKE_PEDAL_R` ± 2 of `BIKE_CRANK`, on opposite sides of it, and swapped between the poses).
- [ ] **Step 2: Run** both files — FAIL.
- [ ] **Step 3: Implement** scenes, helpers, the three entries and the three figures. Keep every scene readable at 44 px: few, bold lines.
- [ ] **Step 4: Run** both files, then everything, typecheck — PASS (the existing box, proportion and render tests cover the new figures).
- [ ] **Step 5: Look at them.** Build the `figure-sheet` harness, shoot the three figures; check at 44 px that the machine reads as a reformer and a bike, that the carriage slides under the body without the body floating, that the strap ends in the hand. Fix what looks wrong, shots in `shots/task-4/`.
- [ ] **Step 6: Commit** `Figures: the reformer with its sliding carriage and box, the bike, and their first three exercises`.

### Shape shared by Tasks 5 to 9 (the repertoire, one family per task)

Each of these five tasks has the same files, interfaces and steps; only the rows and the posture tests differ. The brief of one of them is this block, its own heading below, and its rows of the repertoire table.

**Files (each task):**
- Modify: `server/src/catalog/entries/pilates.ts`, `server/src/catalog/anims.ts`, `client/src/anim/sets/pilates.ts`
- Test: `server/src/catalog/catalog.test.ts` (rows appended to `PILATES_EXPECTED`), `client/src/anim/catalog.test.ts`

**Interfaces (each task):**
- Consumes: `REFORMER`, `REFORMER_FOOTBAR`, `REFORMER_RISER`, `REFORMER_DECK_Y`, `carriage`, `reformerBox`, `strap`, `reformerRole` (Task 4); the three figures of Task 4 as the pattern to copy; the `figure-sheet` harness and its `README.md`.
- Produces: the entries of its rows of the repertoire table (values verbatim; `muscles` and `notes` written by the implementer under the rule above the table) and one figure per entry, appended in table order to the three files. No coordinate is given by this plan: draw each figure from the real exercise, two poses at the two ends of the movement, the carriage where the body puts it.

**Steps (each task):**
- [ ] **Step 1:** Append the task's rows to `PILATES_EXPECTED` and write the posture tests listed for the task.
- [ ] **Step 2:** Run both test files — FAIL (entries and figures missing).
- [ ] **Step 3:** Write the entries and the figures.
- [ ] **Step 4:** Run both files, everything, typecheck — PASS, with no name added to the exemption lists.
- [ ] **Step 5:** Shoot every new figure with `figure-sheet` (`shots/task-N/`); check each against the real exercise at 44 px and 300 px, light and dark; fix.
- [ ] **Step 6:** Commit with the task's message.

### Task 5: Footwork and bridges

Rows: the 7 marked 5. Posture tests: `the footwork variations keep the feet on the footbar` (same assertions as the heels figure, for the four two-leg ones); `single-leg footwork: one foot on the bar, the other leg off it` (`ftR` more than 15 px from `REFORMER_FOOTBAR` in both poses); `calf raises: legs straight, the carriage moves a little` (knee within 4 px of the hip→foot line in both poses; carriage travel between 4 and 14 px); `bridges: shoulders on the deck, feet on the bar, the hips rise` (hip at least 20 px higher in pose B; the neck within 6 px of `REFORMER_DECK_Y`; single-leg: one leg in the air). Commit `Catalogue: reformer footwork and bridges`.

### Task 6: Lying with the straps

Rows: the 8 marked 6. Posture tests: `straps on the feet: a strap ends at a foot` (frog, leg circles, leg lowers, short spine: a part of role `strap` to `ftL`); `straps in the hands: a strap ends at a hand` (hundred, coordination, arm pulls, arm circles); `the hundred and coordination lift the head and shoulders` (the head at least 8 px higher than the lying head of `reformer-footwork-heels`, in both poses for the hundred, in pose B for coordination); `short spine rolls the hips over the shoulders` (pose B: hip higher than the neck by more than 30 px). Commit `Catalogue: reformer exercises lying in the straps`.

### Task 7: Sitting and kneeling

Rows: the 11 marked 7. Posture tests: `seated and kneeling arm work: a strap in the hand, the trunk upright` (rowing front and back, chest expansion, biceps curl, triceps press, hug a tree, side arm pull: strap to `haL`; `|neck.x − hip.x|` smaller than `|neck.y − hip.y|` in pose A); `kneeling ones kneel` (chest expansion, side arm pull: knee within 6 px of `REFORMER_DECK_Y`, hip more than 30 px above it); `stomach massage: seated at the front, feet on the bar` (feet within 3 px of `REFORMER_FOOTBAR` in both poses; round and flat differ by the trunk angle by more than 10°); `mermaid bends sideways, teaser balances in a V` (teaser pose B: head and feet both above the hip). Commit `Catalogue: reformer exercises sitting and kneeling`.

### Task 8: On the box

Rows: the 7 marked 8. Posture tests: `box exercises lie or sit on the box` (hip above `REFORMER_DECK_Y` by the box height ± 6 in pose A, for all seven); `T pull opens the arms, swan lifts the chest` (swan pose B: head at least 20 px higher than in pose A); `the short box series does not move the carriage` (the three short box figures: carriage shapes identical in both poses, `way: 'short'`); `hamstring curl bends the knees against a strap` (strap to `ftL`; knee angle closes by more than 40°). Also the final count: `the Pilates entries needing the box are exactly the eight of the table`. Commit `Catalogue: reformer exercises on the box`.

### Task 9: Planks, stretches, legs, side lying

Rows: the 10 marked 9. Posture tests: `long stretch is a plank on the carriage, hands on the footbar` (hands within 4 px of `REFORMER_FOOTBAR`; neck, hip, foot aligned within 8 px); `down stretch kneels with the chest open, up stretch and elephant pike the hips` (up stretch and elephant: hip above the neck in pose A); `the two knee stretches differ by the back` ; `scooter and lunge keep one foot on the floor` (`ftL.y >= 194` in both poses); `side splits stand astride, one foot on the frame and one on the carriage` (`view: 'front'` on the same `REFORMER` scene: the body faces the viewer and the legs open along the machine; `ftL` and `ftR` at least 30 px further apart in pose B, the carriage moving with the foot that stands on it); `side-lying leg press: one foot on the bar`. Also the final counts: `45 Pilates entries, 46 new entries in all` and, in the client file, `KNOWN_ANIMS` still equals the client list (existing test). Commit `Catalogue: reformer planks, stretches and leg work`.

### Task 10: Equipment extras and the discipline chips

**Files:**
- Modify: `client/src/components/EquipmentChoice.tsx`, `client/src/components/ExerciseFilter.tsx`, `client/src/library.ts`, `client/src/components/SwapSheet.tsx`, `client/src/screens/Exercises.tsx` (lines 15, 46, 62), `client/src/screens/Workouts.tsx` (lines 83, 290), `client/src/index.css`
- Test: `client/src/library.test.ts`, `client/src/equipment.test.ts`

**Interfaces:**
- Consumes: `GYM_EXTRAS`, `EquipmentProfile`, `available`, `DISCIPLINE_LABELS`, `LibraryFilter.discipline`, `disciplinesFor`, `filterExercises` (Task 2).
- Produces:
  - `equipment.ts`: `withExtra(profile: EquipmentProfile, tag: Equipment, on: boolean): EquipmentProfile` (gym only; no `extras` key when none is left) and `switchMode(profile: EquipmentProfile | null, mode: 'gym' | 'home'): EquipmentProfile` (gym → home: `items` = the extras; home → gym: `extras` = the items that are `GYM_EXTRAS`).
  - `EquipmentChoice`: in gym mode, under the two mode buttons, a line "J’ai aussi" with the three ticks (same `equip-item` buttons as the home list).
  - `library.ts`: `DISCIPLINE_KEY = 'trainerr.discipline'`; `groupsOf(all: Exercise[], discipline: Discipline): MuscleGroup[]` (strength: all of `MUSCLE_GROUPS`; otherwise only the groups that have an exercise of that discipline); `substitutes` also requires the same discipline as `current`.
  - `ExerciseFilter({ filter, onChange, profile, all })`: a row of discipline chips (`role="group"`, `aria-label="Disciplines"`) above the group chips, only when `disciplinesFor(all, profile).length > 1`, one chip per discipline of that list; choosing one stores it under `DISCIPLINE_KEY` and clears `group`. `initialFilter(profile, all)` starts from the stored discipline when it is still in `disciplinesFor`, else `strength`.
  - Catalogue sheet (`Exercises.tsx` line 62): a springs exercise says `résistance en ressorts` where a weighted one says `avec charge`.

- [ ] **Step 1: Write the failing tests.** `library.test.ts`: `substitutes stay in the discipline` (a Pilates core exercise is never offered for a strength core one, and the reverse); `groupsOf` (cardio → `['quadriceps']`; strength → the 12); `a stored discipline that is no longer available falls back to strength` (pure helper `startDiscipline(stored: string | null, availableList: Discipline[]): Discipline`). `equipment.test.ts`: `withExtra` adds, removes, and leaves `{ mode: 'gym' }` exactly when the last one goes; `switchMode` both ways; Review Focus 3: `unticking the reformer leaves strength only` (`disciplinesFor` back to `['strength']`, `startDiscipline('pilates', ['strength']) === 'strength'`).
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the whole client, typecheck — PASS.
- [ ] **Step 5: Look at it** (375 px then 1024 px, light and dark): equipment in gym mode with and without ticks and in home mode; the Exercises screen and the picker of the workout editor **without** the chips (a gym member with no tick: compare with a shot taken on the commit before this task, it must be the same screen) and **with** them (reformer ticked: Musculation / Pilates; reformer and bike: three chips); the Pilates list with its figures. Nothing overflows at 375 px.
- [ ] **Step 6: Commit** `Equipment extras in gym mode, discipline chips in the library and the picker`.

### Task 11: The workout editor and the programme lines

**Files:**
- Modify: `client/src/format.ts`, `client/src/screens/Workouts.tsx` (item state lines 68, 110, 128; the item card lines 171–255), `client/src/screens/Home.tsx` (line 55), `client/src/components/ProgramView.tsx`
- Test: `client/src/format.test.ts` (create it if absent), `client/src/library.test.ts` or a new `client/src/editor.test.ts` for the pure helpers

**Interfaces:**
- Consumes: `WorkoutItem.springs`, `Exercise.load / discipline / defaultSprings`, `MAX_SPRINGS` (Tasks 1, 3).
- Produces, in `format.ts`:
  ```ts
  export function fmtSprings(n: number): string;        // '0 ressort', '1 ressort', '3 ressorts'
  export function fmtMinutes(seconds: number): string;  // '20 min' (rounded, at least 1)
  export function fmtTarget(t, mode, minutes = false): string;   // minutes: '20 min', '15–20 min'
  export function fmtSpec(item, mode, minutes = false): string;
  ```
  and, exported from `Workouts.tsx`'s helper module (new `client/src/editor.ts`): `newItem(ex: Exercise): { sets; targetMin; targetMax; weight; springs; restSeconds }` — springs exercise in reps `{ 1, 6, 10, null, ex.defaultSprings, 0 }`, timed springs `{ 1, 60, 60, null, default, 0 }`, cardio `{ 1, 1200, 1200, null, null, null }`, anything else today's values (`3`, `8–12` or `30–45`, `null`, `null`, `null`); `restChoices(ex: Exercise, rest: number | null): number[]` — today's `REST_STEPS` (plus the current value), with `0` first only when the exercise is not `strength` or the item already rests 0.
- Editor rules: a springs exercise shows a "Ressorts" `Stepper` (0 to 5, step 1) in place of the weight field and has no "Matériel" select; the rest select shows `0` as "Enchaîner"; a cardio exercise shows one field "Durée (min)" in place of the two target fields (stored in seconds, min = max); the folded summary line reads `1 × 6–10 · 3 ressorts · enchaîné` and `1 × 20 min`. Home and `ProgramView` print `· 3 ressorts` where they print the weight, and `20 min` for the bike.

- [ ] **Step 1: Write the failing tests:** `fmtSprings` (0, 1, 3), `fmtMinutes` (1200 → `20 min`, 20 → `1 min`), `fmtTarget` with minutes (1200/1200 → `20 min`, 900/1200 → `15–20 min`) and without (unchanged outputs for `8–12`, `45–60 s`, `max`); `newItem` for the four kinds; `restChoices` (a strength exercise never gets 0; a Pilates one gets it first; a strength item already at 0 keeps it).
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.** The save (`Workouts.tsx` line 128) sends `springs`.
- [ ] **Step 4: Run** the whole client, typecheck — PASS.
- [ ] **Step 5: Look at it:** the editor on a workout mixing a springs exercise, the hundred, the bike and a barbell exercise, folded and unfolded; the same workout on Home. The barbell item must look as before.
- [ ] **Step 6: Commit** `Workout editor: springs, "Enchaîner", and the bike in minutes`.

### Task 12: The run screen

**Files:**
- Modify: `client/src/format.ts`, `client/src/runner.ts` (`canLoad`, `Prep`, `prepFor`), `client/src/screens/Run.tsx` (`WorkView` line 409, the steppers line 490, the last-time line 435, `PrepCard` line 310, the `onDone` payload line 505)
- Test: `client/src/runner.test.ts`, `client/src/format.test.ts`

**Interfaces:**
- Consumes: `startSprings`, `Step.springs`, `completeSet` at rest 0 (Task 3); `fmtSprings`, `fmtMinutes` (Task 11).
- Produces:
  ```ts
  // format.ts — null for a strength exercise: the caller's code of today then runs unchanged
  export function disciplineSetsLine(sets: PerformedSet[], ex: Pick<Exercise, 'mode' | 'load' | 'discipline'>): string | null;
  ```
  Springs, same number on every set: `8 reps · 3 ressorts`, `8 · 8 reps · 3 ressorts`, `60 s · 2 ressorts`; different numbers: each set in full, `8 reps · 3 ressorts, 8 reps · 2 ressorts`; a set with no springs noted: without the springs part; cardio: `20 min`.
  `canLoad(exercise: Pick<Exercise, 'mode' | 'load' | 'discipline'>)`: true only for `strength`, mode `reps`, load `none`. `Prep` gains `springs: number | null`; `prepFor` on a springs exercise gives `weight: null`, `springs` = `startSprings(...)`, `lastLine` from `disciplineSetsLine`; on a cardio one `lastLine` in minutes.
- Screen rules: a springs exercise shows a "Ressorts" stepper (0 to `MAX_SPRINGS`, step 1, no unit) in place of "Charge", no plates line, no "Lest"; the set is saved as `{ reps | seconds, weight: null, springs }`. "Dernière fois :" uses `disciplineSetsLine`. The prep card says `Prépare 3 ressorts`. The bike: the stepper is labelled "Durée", counts in minutes (step 1 min, at least 1), the clock stays `mm:ss`, the labels under it read "Touche pour lancer le chrono", "Pédale", "Terminé !" (never "Tiens la position" / "Tenu !"). After a step whose rest is 0 the next step's `WorkView` mounts fresh (its state is keyed by the step).

- [ ] **Step 1: Write the failing tests.** `format.test.ts`: the six lines above, and `null` for a strength exercise. `runner.test.ts`: `no added load on a Pilates or cardio exercise` (`canLoad` false; true for `pullup` as today); `prepFor on a springs exercise prepares springs, never a weight`; `prepFor on a strength exercise is unchanged` (the existing expectations, plus `springs: null`); Review Focus 4: `replacing a springs exercise by a kilogram one mid-run` (`buildSteps` with a swap: the replaced steps have `springs: null`; `startSprings` on the way back to the planned exercise uses the set already done in this run).
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the whole client, typecheck — PASS.
- [ ] **Step 5: Look at it:** the run screen on a springs exercise (first time, and with a "Dernière fois" line), on the hundred, on the bike; a Pilates workout whose items all rest 0 run from the first set to the summary without a rest screen; a rest screen before a springs exercise (item with rest 30) showing the prep card; a strength exercise, unchanged. A bike ride of 20 min is saved as `seconds: 1200` (read the saved session). Then Review Focus 3 by hand: untick the reformer in another tab mid-run, finish the run, the session is saved.
- [ ] **Step 6: Commit** `Run screen: springs stepper, flowing sessions, the bike as a duration`.

### Task 13: History, feed, weekly summary, member pages

**Files:**
- Modify: `server/src/app.ts` (`q.sessionSets` and the set JSON of `GET /api/sessions/:id`), `server/src/feed.ts`, `server/src/weekly.ts` (`BestSet`, `SetRow`, the three `SELECT`s, `WeeklyExercise`), `client/src/types.ts`, `client/src/components/SessionSets.tsx`, `client/src/components/SessionEdit.tsx`, `client/src/components/FeedCard.tsx` (line 36), `client/src/screens/Feed.tsx` (line 54), `client/src/screens/History.tsx`, `client/src/weekly.ts` (line 40), `client/src/screens/Weekly.tsx` (line 194)
- Test: `server/src/feed.test.ts`, `server/src/weekly.test.ts`, `server/src/app.test.ts`, `client/src/feed.test.ts`, `client/src/weekly.test.ts`, `client/src/components/SessionEdit.test.ts`

**Interfaces:**
- Consumes: `session_sets.springs`, `exercises.discipline` (Tasks 1, 3); `fmtSprings`, `fmtMinutes`, `disciplineSetsLine` (Tasks 11, 12).
- Produces:
  - Session detail: each set gains `discipline: Discipline` (`strength` when its exercise was deleted).
  - `FeedItem` gains `exercises: number` (distinct exercises of the session) and `strengthOnly: boolean` (no set of a `pilates` or `cardio` exercise). `feedFigures(i)`: the kilogram figure when `volume > 0`; otherwise, when `!strengthOnly`, `plural(i.exercises, 'exercice')`; otherwise nothing, as today.
  - `BestSet` gains `springs?: number` — the key is present only on a set that has springs (never `springs: null`: the AI history is serialised from it and must not change for strength). `compareSets` ignores it. `WeeklyExercise` gains `discipline: Discipline`.
  - Client `bestText(b, discipline?)`: `8 reps · 3 ressorts` with springs, `20 min` for cardio, today's text otherwise. `Weekly.tsx` line 194: a cardio exercise reads `20 min` where a timed one reads `… s tenues`.
  - `groupSets` (SessionSets): springs written like a load, once at the end when equal (`8 · 8 · 3 ressorts`), cardio values in minutes. `SessionEdit`: a springs set edits "ressorts" (0 to 5) where a kilogram set edits kg, a cardio set edits minutes; `SetChange` gains `springs?: number | null`.

- [ ] **Step 1: Write the failing tests.**
  - `feed.test.ts`: `springs add nothing to the volume` (a session of 3 Pilates sets with reps and springs: `volume === 0`, `exercises === 1`, `strengthOnly === false`); `a mixed session counts its kilogram sets only` (Review Focus 5: 2 sets of 10 × 20 kg and 2 Pilates sets → `volume === 400`); `a bodyweight strength session is strengthOnly`.
  - `weekly.test.ts`: `the week's volume ignores springs`; `a best set with springs carries them, a strength one has no springs key` (`assert.ok(!('springs' in best))`); `each exercise says its discipline`.
  - `app.test.ts`: `a session detail tells the discipline of each set`.
  - Client: `feedFigures` for the three cases (`['42 min', '8 séries', '6 exercices', '+130 XP']` for Pilates; the bodyweight strength session unchanged: no exercise figure); `bestText` three cases; `groupSets` on springs and on the bike; `SessionEdit` change list with springs.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.** `Stats.tsx` and `client/src/stats.ts` are not touched (see Questions 5).
- [ ] **Step 4: Run** everything, typecheck — PASS; the frozen-prompt tests of Task 1 still pass.
- [ ] **Step 5: Look at it:** a feed card and a history line of a Pilates session, of a mixed one and of a strength one; the session detail and its correction form; the weekly summary of a week with Pilates and the bike; another member's page showing a Pilates programme.
- [ ] **Step 6: Commit** `History, feed and weekly summary read springs and minutes, never kilograms`.

### Task 14: "Créer avec l’IA" in Pilates

**Files:**
- Modify: `server/src/ai/programme.ts`, `client/src/ai.ts` (lines 81–183), `client/src/screens/AiProgram.tsx` (the form near line 245, the calls lines 68 and 85)
- Test: `server/src/ai/programme.test.ts`, `client/src/ai.test.ts`

**Interfaces:**
- Consumes: `allowedCatalogue(profile, discipline)` (Task 1), `available` (Task 2), `parseItems` / `appendWorkouts` with `springs` and rest 0 (Task 3), `fmtSprings` (Task 11).
- Produces (server):
  ```ts
  export const PROGRAMME_DISCIPLINES = ['strength', 'pilates'] as const;
  export const PILATES_GOALS = ['tone', 'mobility', 'core'] as const;       // Goal = the four of today | these three
  // ProgrammeForm gains: discipline: 'strength' | 'pilates'  (absent in the body = 'strength')
  // ProgrammeDraft item gains, in a Pilates draft only: springs: number; rest: number
  export function cleanProgramme(raw: unknown, profile: EquipmentProfile, sessionsPerWeek: number, discipline?: 'strength' | 'pilates'): ProgrammeDraft;
  export const PILATES_PROGRAMME_SCHEMA;   // PROGRAMME_SCHEMA with springs and rest (integers) required on each item
  ```
  `parseForm`: the goal must be one of the discipline's (`'Choisis un objectif.'`); `pilates` without the reformer in the form's equipment → `'Il te faut un reformer pour un programme Pilates.'`. `cleanProgramme` in Pilates: every slug is a `pilates` entry doable with the profile, `springs` an integer 0 to 5, `rest` 0 or 10 to 600; in strength: every slug is a `strength` entry, and nothing else changes. `POST /api/ai/programme/apply` takes `discipline` (absent = strength) and writes `springs` and `rest_seconds` of a Pilates draft. The answer's `exercises` gain `load`.
- `programmeTask` in Pilates: system = `PILATES_SYSTEM` below, schema = `PILATES_PROGRAMME_SCHEMA`, goal texts `tone: 'tone and posture'`, `mobility: 'mobility'`, `core: 'core strength'`, catalogue lines `slug | name | group | muscles | mode | usual springs`. In strength: system, user and schema byte-identical to today (the Task 1 test).
- `PILATES_SYSTEM` (exact copy):
  ```
  You are a Pilates teacher building a weekly reformer programme for one person.
  Answer only with the JSON object described by the schema.
  Write every name, subtitle, warm-up and the explanation in French, in an informal tone ("tu"). Keep them short and concrete.
  Rules:
  - Choose exercises only among the listed slugs, exactly as written. Never invent a slug. Use each slug at most once per workout.
  - Build each workout as one flowing class: footwork first to warm up, then the work lying down, the arms and the trunk, the work on the box when the person has one, the planks and standing work, and a stretch to finish (mermaid, elephant, down stretch).
  - One or two sets of 6 to 10 slow, controlled repetitions (min, max). For an exercise whose mode is "time", min and max are seconds.
  - "springs" is the number of identical springs for that exercise, an integer from 0 to 5. Start from the usual number given with each exercise. Fewer springs is often harder, not easier: never add springs to make an exercise progress.
  - "rest" is the rest after each set of that exercise, in seconds: 0 between most exercises so the class flows, 10 to 600 only where a real pause helps.
  - Never work to failure, never plan a progression by load. Progress comes from control, range and precision.
  - Respect the form: exactly the requested number of sessions per week, sessions that fit the available time, the level, the goal and the person's notes.
  - "schedule" has 7 entries, Monday first: for each day, the index of a workout in "workouts", or null for a rest day. It has exactly as many non-null days as sessions per week, and every workout appears at least once.
  - Between 1 and 7 workouts, 1 to 15 exercises each, 1 to 20 sets.
  - "warmup" is a short warm-up for that workout (breathing, pelvic tilts, a roll down). "subtitle" is a few words (80 characters at most). "explanation" says in a few sentences why the programme is built this way (1500 characters at most).
  ```
- Produces (client `ai.ts`): `PILATES_GOALS: { id; label }[]` with labels exactly "Tonus et posture", "Mobilité", "Gainage"; `ProgrammeForm.discipline`; `goalsFor(discipline)`; `withDiscipline(form, discipline): ProgrammeForm` (goal reset to the first of its list); `canPilates(equipment: EquipmentProfile): boolean`; `applyBody(draft, mode, equipment, discipline)`; `draftProgram` carries `springs` and `rest` into the previewed items. `AiProgram.tsx`: a segmented choice "Discipline" — "Musculation", "Pilates reformer" — above "Objectif", rendered only when `canPilates(form.equipment)`; when the equipment changes and the reformer goes, the form returns to strength.

- [ ] **Step 1: Write the failing tests.**
  - `programme.test.ts`: `a Pilates form offers only Pilates entries the equipment allows` (profile `{ mode: 'home', items: ['reformer'] }`: every catalogue line of `programmeTask(...).user` starts with `reformer-`, none needs the box; with the box they appear; `exercise-bike` never); `the strength form of a member who owns a reformer offers no Pilates entry`; `springs and rest are checked` (`springs: 6`, `springs: 1.5`, missing `springs`, `rest: 5`, `rest: 601` → `AiFailure('invalid_answer')`; `springs: 0, rest: 0` accepted); `a strength slug in a Pilates answer is refused, and the reverse`; `Pilates without a reformer is refused by the form` (400 with the message); `a Pilates goal on a strength form is refused`; `apply writes springs and a rest of 0` (rows of `workout_items`: `springs = 3`, `rest_seconds = 0`, `weight IS NULL`); `a body without discipline is a strength form` .
  - `ai.test.ts`: `goalsFor`, `withDiscipline` resets the goal, `canPilates` for gym, gym + extras, home; `programmeBody` carries the discipline; `draftProgram` keeps springs.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** everything, typecheck — PASS.
- [ ] **Step 5: Look at it** with `testAi` answering a fixed Pilates draft: the form in both disciplines (reformer ticked), the form of a member without the reformer (no "Discipline" choice: same screen as before this task), the proposal of a Pilates programme with its springs, then the created workouts in the editor.
- [ ] **Step 6: Commit** `AI programme: a Pilates reformer discipline with its own brief, goals and checks`.

### Task 15: What Pilates switches off

**Files:**
- Modify: `client/src/runner.ts` (`adviceFor`, `startValue`), `client/src/screens/Run.tsx` (the two calls), `server/src/records.ts`, `server/src/weekly.ts` (the records block near line 261), `server/src/ai/context.ts` (`exerciseDetail`), `server/src/ai/analysis.ts` (`ProgrammeView`, `programmeView`, `RULES.weight`, `RULES.swap`, `analysisTask`), `server/src/garminSync.ts` (`counts`, `pending`, `sets`, the count check line 181), `server/src/mcp.ts`
- Test: `client/src/runner.test.ts`, `server/src/records.test.ts`, `server/src/weekly.test.ts`, `server/src/ai/analysis.test.ts`, `server/src/ai/context.test.ts`, `server/src/garminSync.test.ts`, `server/src/mcp.test.ts`, `server/src/xp.test.ts`

**Interfaces:**
- Consumes: `exercises.discipline`, `session_sets.springs`, `workout_items.springs`.
- Produces:
  - `adviceFor(exercise: Pick<Exercise, 'mode' | 'weighted' | 'slug' | 'discipline'>, …)`: `null` when the discipline is not `strength`. `startValue(step, mode, last, progress = true)`: with `progress` false a timed target is never raised over last time's; `Run.tsx` passes `exercise.discipline === 'strength'`.
  - `sessionRecords` and the weekly `records`: a set whose exercise is `pilates` or `cardio` is never a record (a deleted exercise counts as today).
  - `ProgrammeView` item gains `discipline: Discipline; springs: number | null`. In the request, a non-strength item carries `discipline` and, when loaded in springs, `springs`; a non-strength exercise of the history carries `discipline`, its sets read `{ reps, seconds, springs }` (springs) or `{ minutes }` (cardio); non-strength lines of the available list end with ` | pilates` or ` | cardio`. Strength items, sets and lines keep exactly today's keys. When the programme or the history holds a non-strength exercise, this line follows the history (exact copy): `Exercises marked "pilates" or "cardio" are not strength work: their resistance is a number of reformer springs (0 to 5, fewer is often harder) or a duration in minutes. Never suggest a "weight" change or any progression by load on them, and never present more springs or a longer ride as better.`
  - `RULES.weight.check` returns `null` on a non-strength item; `RULES.swap` requires the same discipline on both sides (check and apply).
  - Garmin: a strength set is one whose exercise is `strength` or deleted. Only sessions with at least one strength set are pending and counted in the status totals; only strength sets are built into the payload, and Garmin's `active` count is compared with that number; the activity (name, start, duration) still comes from the whole session.
  - MCP: sets gain `springs`, programme items gain `springs`, exercises gain `discipline` and `load`; the French descriptions say "charge en kg ou nombre de ressorts".

- [ ] **Step 1: Write the failing tests.**
  - `runner.test.ts`: `no advice on a Pilates or a cardio exercise` (sets at the top of the range on every set → `null`; the same sets on a strength exercise still give `beyond` / `longer`); `the bike's timer is not raised after a full ride` (`startValue(..., false)` returns the target 1200, where `true` returns 1205).
  - `records.test.ts`: `more reps on a Pilates exercise is not a record` (0); `a mixed session counts its strength record only` (1). `weekly.test.ts`: the same for the week's `records`.
  - `analysis.test.ts`: `the request of a strength-only member is unchanged` (Task 1 file, still equal); `Pilates and cardio are listed with springs and minutes and the rule line` (assert the three shapes and the exact line); `a weight suggestion on a Pilates item is dropped`; `a swap across disciplines is dropped, inside the discipline kept`. `context.test.ts`: `exerciseDetail` shapes.
  - `garminSync.test.ts`: `a Pilates session is not sent and nothing says so` (bridge receives no command; `status()` has the same `total` and `sent` as before the session; `garmin_error IS NULL`); `a bike session is not sent`; `a mixed session sends its strength sets only` (payload has 2 active sets out of 5 done, the bridge answering `active: 2` confirms it, `duration` is the whole session's).
  - `mcp.test.ts`: `sets and programme items show springs`. `xp.test.ts` or `app.test.ts`: `a Pilates session of 8 sets earns 130 XP`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** everything, typecheck — PASS.
- [ ] **Step 5: Commit** `Pilates and cardio: no progression advice, no record, no load suggestion, nothing sent to Garmin`.

### Task 16: Public text, whole-branch verification, the screens

**Files:**
- Modify: `README.md` (the "Your equipment" and "Your own program" lines near lines 27–30, the Garmin line), `client/public/privacy.html` (line 24)

- [ ] **Step 1: `README.md`** (follow the `open-source-readme` skill, change nothing else): the catalogue count becomes 196 exercises, each with its animated figure; one line for Pilates on a reformer (45 exercises loaded in springs, flowing sessions, an AI programme that is Pilates only) and the exercise bike; Garmin: strength sets only, a Pilates or bike session is not sent.
- [ ] **Step 2: `privacy.html`:** "Si tu relies Garmin Connect, tes séances y sont envoyées" becomes the same sentence limited to "tes séances de musculation".
- [ ] **Step 3: Verify everything:** all server node tests, whole client Vitest, typecheck, `docker run --rm -v "$PWD":/app -w /app node:26-bookworm-slim npm run build`, then `docker build .` — all green. Start the built image with `AUTH_MODE=none` and an empty data folder: the bootstrap answers and lists 196 built-in exercises.
- [ ] **Step 4: The screens of the spec,** at 375 px then 1024 px, light and dark, on an invented member (shots in `shots/task-16/`): equipment; picker with and without the discipline chips; AI form in both disciplines; editor and run screen on a springs exercise; run screen on the bike; a feed card and a history line of a Pilates session; three or four figures per family (ten families). Then the strength-only check: a gym member with no tick, on the commit before Task 1 and on the head — library, picker, AI form, run screen on a weighted exercise and Stats, side by side: identical.
- [ ] **Step 5: Search the diff** of the branch since `f194659` for anything personal (names, addresses, real data) and for a changed dependency version: none.
- [ ] **Step 6: Commit** `README and privacy page: Pilates on a reformer and the exercise bike`. Do not push.

---

## Questions for the controller

Each one names a spec line the code makes impossible or awkward, and the reading the tasks take.

1. **Shoulder rests in the static scene.** The spec puts them in `REFORMER` (static). They are bolted to the carriage: static ones would stay behind while the shoulders they hold slide away. The plan draws them with the carriage part (Task 4).
2. **Hiding, not only the chips.** The spec says the discipline chips appear only with a second discipline. Today the library and the picker list the whole catalogue whatever the equipment, so 46 new entries would show up for everyone. To keep "nothing changes on screen", the list is always filtered on one discipline, `strength` when there are no chips (Task 2).
3. **"A figure sits in the set of its muscle group"** is an existing client test; `sets/pilates.ts` and `cardio.ts` break it. The plan changes that test: those two sets are keyed by discipline (Task 4). Side splits is the one figure with `view: 'front'` on that side-view scene: the body faces the viewer while the legs open along the machine.
4. **Exercise count in place of the volume.** A strength session without weights shows no volume figure today. Showing "6 exercices" there would change the feed of strength-only members, so the count appears only when the session holds a Pilates or cardio set (Task 13).
5. **"Never tenue" against "the Stats tab keeps working as it is".** In Stats the bike will read "… s tenues" and "Meilleure tenue", because the non-goal leaves that tab alone. Run screen, history, feed and weekly summary say minutes.
6. **"Enchaîner" in the editor** is offered on Pilates and cardio items only (and on an item already at 0), so the rest menu of a strength exercise does not change; the server accepts 0 on any item, as the spec says.
7. **"Nothing is shown about the skip" on Garmin.** The status counts every session against those sent, so a Pilates session would stay "to send" for ever. The plan leaves sessions with no strength set out of both numbers (Task 15).
8. **Two columns, three values.** The spec names `discipline` and `load_kind`; `defaultSprings` gets no column and is read from the code catalogue. `load_kind` stays NULL on a member's own exercise so that it keeps following `weighted` when edited.
9. **Home's "environ N min"** counts 45 s per set plus the general rest: it will overestimate a flowing Pilates workout and underestimate the bike. Left as is, because a better estimate would change the figure strength members see.
10. **Footwork heels, toes and V** are nearly the same drawing in side view. The test of Task 4 requires every Pilates figure to differ (pose, prop or part); how they differ (a drawn foot, the heel height) is the implementer's.
