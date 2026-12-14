# Exercise library and equipment (milestone 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A shared catalogue of about 150 exercises filed by muscle group and equipment, an equipment profile per member ("gym" in one choice, or a home checklist), and an exercise screen and picker that search and filter on both.

**Architecture:** The catalogue is a data module on the server (`server/src/catalog/`), upserted into `exercises` by `slug` at start-up; the database row stays what the rest of the app reads. A one-time migration gives slugs to the built-in rows that exist. The Garmin label becomes a property of the catalogue entry instead of being derived from the figure. The equipment profile is a per-member setting; filtering happens on the client from fields the bootstrap already carries.

**Tech Stack:** Hono 5, `node:sqlite`, Node 26, React 19 + Zustand, `node --test` (server), vitest (client). No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-14-members-feed-ai-design.md` (section "2. Exercise library and equipment"). Milestone 1 (accounts) is released; milestones 3 and 4 get their own plans.

## Global Constraints

- Production runs this code on real data: schema and data changes only in `migrate()` / `runDataMigrations` (`server/src/db.ts`, `server/src/migrations.ts`), idempotent, in a transaction, with a `migrated:<id>` marker for one-time data steps. No exercise id may change: programmes and history point to ids.
- Catalogue exercises (`builtin = 1`, `user_id IS NULL`) are read-only for every member (already enforced: 403). A member's own exercises stay editable.
- Muscle groups, exact slugs: `chest`, `back`, `shoulders`, `biceps`, `triceps`, `forearms`, `quadriceps`, `hamstrings`, `glutes`, `calves`, `core`, `full-body`. French labels: Pectoraux, Dos, Épaules, Biceps, Triceps, Avant-bras, Quadriceps, Ischio-jambiers, Fessiers, Mollets, Abdos et tronc, Corps entier.
- Equipment tags, exact slugs: `bodyweight`, `dumbbells`, `barbell`, `ez-bar`, `bench`, `pull-up-bar`, `dip-station`, `bands`, `kettlebell`, `ab-wheel`, `cable`, `machine`, `smith`, `leg-press`. French labels: Poids du corps, Haltères, Barre, Barre EZ, Banc, Barre de traction, Barres de dips, Élastiques, Kettlebell, Roue abdominale, Poulie, Machines guidées, Smith machine, Presse à cuisses. An exercise lists everything it needs; `bodyweight` alone means no equipment.
- Garmin: a session must never be sent twice and the sync stops at the first refusal, so a catalogue entry may only carry a Garmin label that is already known to be accepted: one of the exact `[category, name]` pairs present today in `BY_ANIM` (`server/src/garmin.ts`), or one of those categories with name `null`. Anything else has no label and goes up as `TOTAL_BODY` / `null`, as custom exercises without a figure do today.
- Figures: `anim` must be one of the existing figure slugs (`client/src/anim/catalog.ts`) and only when the movement is the same or very close; otherwise `null`. No new figure.
- The app is used mostly on phones: design and check every screen at 375 px first, then 1280×800. Tap targets at least 44 px. Build target es2019, no `:has`, container queries or CSS nesting; no class named `.pop`, `.last` or `.sheet` (they clash with Inkrr). The yellow `--score` is reserved for XP, the "Reprendre" button and the figures' equipment.
- Interface text and exercise instructions in French, informal "tu", curly apostrophes; code, comments, commits in English. Public repository: nothing personal.
- Commit on the local branch after each task, author already configured, message ending with the `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>` line. Never push (the controller pushes at the end).
- Node 26 through Docker: `docker run --rm --user $(id -u):$(id -g) -e HOME=/tmp -v "$PWD":/app -w /app/server node:26-bookworm-slim sh -c 'node --test --experimental-strip-types src/*.test.ts src/catalog/*.test.ts'`; client `-w /app`, `npm test --workspace client`; `npm run typecheck`; `npm run build`. All must pass at the end of each task.

## Review Focus

1. A database that already has the 23 seeded built-ins plus the legacy built-in "Rowing haltère à un bras" (the production case): after start-up every one of them has a slug, the same id, the same history and workout items, and there is no duplicate name in the catalogue.
2. A built-in row that was edited before the lock (different notes, or an uploaded photo): it keeps its id and content and becomes a personal exercise of member 1; the catalogue entry appears next to it as a new row.
3. A member with the home profile and nothing ticked: bodyweight exercises are still offered; the picker never shows an empty list without saying why.
4. A workout that contains an exercise outside the member's equipment (copied programme, changed profile): it still opens, runs and saves; the filter only affects lists.
5. A catalogue entry renamed or re-tagged in a later release: the row is updated in place at start-up, history keeps the name it had (session_sets.exercise_name), nothing is duplicated.

---

### Task 1: Catalogue module, schema, slug migration and sync

**Files:**
- Create: `server/src/catalog/types.ts`, `server/src/catalog/anims.ts`, `server/src/catalog/entries/legacy.ts`, `server/src/catalog/index.ts`, `server/src/catalog/sync.ts`, `server/src/catalog/catalog.test.ts`, `server/src/catalog/sync.test.ts`
- Modify: `server/src/db.ts` (columns, call order), `server/src/app.ts` (`exerciseJson`), `server/package.json` (test script globs `src/catalog/*.test.ts`), `client/src/types.ts`

**Interfaces — Produces:**
```ts
// catalog/types.ts
export const MUSCLE_GROUPS = ['chest','back','shoulders','biceps','triceps','forearms','quadriceps','hamstrings','glutes','calves','core','full-body'] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];
export const EQUIPMENT = ['bodyweight','dumbbells','barbell','ez-bar','bench','pull-up-bar','dip-station','bands','kettlebell','ab-wheel','cable','machine','smith','leg-press'] as const;
export type Equipment = (typeof EQUIPMENT)[number];
export interface CatalogEntry {
  slug: string;              // ^[a-z0-9-]{2,48}$, stable for ever
  name: string;              // French, unique in the catalogue
  group: MuscleGroup;
  muscles: string;           // French free text, e.g. 'Dos, biceps'
  equipment: Equipment[];    // at least one
  mode: 'reps' | 'time';
  weighted: boolean;
  unilateral: boolean;
  notes: string;             // instructions
  anim: string | null;       // a slug of KNOWN_ANIMS
  garmin: [category: string, name: string | null] | null;
}
// catalog/anims.ts
export const KNOWN_ANIMS: readonly string[]; // the 24 figure slugs of client/src/anim/catalog.ts
// catalog/index.ts
export const CATALOG: CatalogEntry[];                      // all entries files concatenated
export function validateCatalog(entries: CatalogEntry[]): string[]; // problems, empty when valid
// catalog/sync.ts
export function migrateBuiltinsToCatalog(db: DatabaseSync): void; // one-time, marker 'migrated:catalogue-slugs'
export function syncCatalog(db: DatabaseSync, entries?: CatalogEntry[]): void; // every start
```
`exercises` gains `slug TEXT` (unique index where not null), `muscle_group TEXT`, `equipment TEXT` (JSON array), `garmin_category TEXT`, `garmin_name TEXT`. `exerciseJson` and the client `Exercise` type gain `slug: string | null`, `group: MuscleGroup | null`, `equipment: Equipment[]` (custom exercises: `null`, `null`, `[]`).

`entries/legacy.ts` holds the 23 exercises of `SEED_EXERCISES` plus "Rowing haltère à un bras" (slug `one-arm-row`, anim `row`), with the same name, muscles, mode, weighted, unilateral, notes and anim as `seed.ts`, a group, equipment tags, and the Garmin pair `BY_ANIM` gives them today. Slug = the anim slug, except `one-arm-row`. `seed.ts` keeps `SEED_EXERCISES` as the frozen reference of the pre-catalogue texts.

`migrateBuiltinsToCatalog` (once): for each row with `builtin = 1 AND slug IS NULL`: it matches a legacy entry when the name is equal, `media IS NULL`, and its notes, muscles and anim equal the `SEED_EXERCISES` text of that name ("Rowing haltère à un bras", absent from the seed, matches on name and no media alone) → the row gets the slug. Otherwise the row becomes `builtin = 0, user_id = 1` (same id, content untouched).

`syncCatalog` (every start, after the migration, in one transaction): upsert each entry by slug; an existing row is updated in place (name, muscles, group, equipment, mode, weighted, unilateral, notes, anim, garmin), a missing one is inserted with `builtin = 1`, `user_id NULL`. A built-in row whose slug is no longer in the catalogue is left alone. `seedIfEmpty` keeps seeding workouts by exercise name, so on a fresh database the catalogue is synced first and the seed finds its exercises by name instead of inserting them.

- [ ] **Step 1: Failing tests** `catalog.test.ts`: `the catalogue is valid` (`validateCatalog(CATALOG)` is `[]`); `validateCatalog` reports each of: duplicate slug, duplicate name, bad slug format, unknown group, empty equipment, unknown equipment tag, unknown anim, notes shorter than 60 characters, a Garmin pair or category absent from the accepted list; `every seeded exercise has a legacy entry with the same text`.
- [ ] **Step 2: Failing tests** `sync.test.ts` (Review Focus 1, 2, 5): `a database from before the catalogue keeps ids, history and items` (fixture: open a database with the released schema, insert the 23 seed rows + the legacy row as `builtin = 1`, a workout item and a session set on two of them; run; assert ids unchanged, slugs set, counts of items and sets unchanged, no two built-ins share a name); `an edited built-in becomes member 1's exercise and the catalogue entry is added next to it` (one with changed notes, one with `media`); `sync twice changes nothing`; `a renamed entry updates the row in place` (call `syncCatalog(db, modifiedEntries)`); `a fresh database gets the catalogue and the seeded programme points to catalogue rows`.
- [ ] **Step 3: Run** both files — expect FAIL. **Step 4: Implement.** **Step 5:** update `app.test.ts` expectations that count exercises only where the count legitimately changes (say which in the report). **Step 6: Run** the full server suite, client tests, typecheck — PASS.
- [ ] **Step 7: Commit** `Catalogue: data module, slugs for the built-in exercises, sync at start-up`.

### Task 2: Garmin label from the catalogue

**Files:** Modify `server/src/garmin.ts`, `server/src/garminSync.ts`, their tests.

**Interfaces — Produces:** `garminExercise(ex: { garminCategory: string | null; garminName: string | null; anim: string | null; name: string }): GarminExercise`

Order: the row's own label when `garminCategory` is set; else today's rule (figure, then legacy name) — that keeps personal exercises and deleted ones as they are; else `TOTAL_BODY` / `null`. `garminSync.ts` reads the two columns with the set's exercise.

- [ ] **Step 1: Failing tests:** `a catalogue label wins over the figure` (`{garminCategory:'BENCH_PRESS', garminName:null, anim:'incline-press'}` → `BENCH_PRESS` / `null`); `a personal exercise with a figure keeps today's label`; `no label and no figure is TOTAL_BODY`; `the 24 legacy entries give exactly the label they gave before` (loop over `entries/legacy.ts`, compare with the old `BY_ANIM` result).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** the server suite — PASS. **Step 5: Commit** `Garmin label comes from the catalogue entry`.

### Tasks 3, 4, 5: Catalogue content

One file per muscle group under `server/src/catalog/entries/`, imported by `index.ts`. Legacy entries count toward the totals and are not repeated.

| Task | Files | Entries wanted (catalogue total per group, legacy included) |
|---|---|---|
| 3 | `chest.ts`, `back.ts`, `shoulders.ts` | chest 16, back 20, shoulders 16 |
| 4 | `biceps.ts`, `triceps.ts`, `forearms.ts`, `core.ts` | biceps 12, triceps 12, forearms 5, core 18 |
| 5 | `quadriceps.ts`, `hamstrings.ts`, `glutes.ts`, `calves.ts`, `full-body.ts` | quadriceps 16, hamstrings 10, glutes 10, calves 6, full-body 9 |

Rules for every entry:
- Coverage per group: the classic gym movements (barbell, cable, machines) and several choices for someone at home with dumbbells, a bench, bands or nothing. No two entries that are the same movement under two names. Names as a French lifter says them ("Développé couché", "Tirage vertical", "Soulevé de terre"), English only where French gyms use it ("Hip thrust", "Face pull").
- `notes`: 2 to 4 sentences in the tone of `entries/legacy.ts` — how to set up, the movement, what to feel or the usual mistake. No medical claim, no emoji.
- `equipment`: everything needed (a bench press is `['barbell','bench']`); plates and racks are implied by `barbell`.
- `mode: 'time'` for holds (planks, wall sit, dead hang); `weighted: false` for bodyweight movements; `unilateral: true` when done one side at a time.
- `anim` and `garmin` per the Global Constraints; when in doubt, `null`.

Each task:
- [ ] **Step 1: Failing test** in `catalog.test.ts`: `<group> has at least N entries` for each of the task's groups, and for each group `at least 3 entries need nothing but bodyweight, dumbbells, bench or bands` (forearms, calves: at least 2).
- [ ] **Step 2: Run** — FAIL. **Step 3: Write the entries.** **Step 4: Run** `catalog.test.ts` (validity + counts) and the server suite — PASS.
- [ ] **Step 5: Commit** `Catalogue: <groups>`.

### Task 6: Equipment profile

**Files:** Create `server/src/equipment.ts`, `server/src/equipment.test.ts`, `client/src/equipment.ts`, `client/src/equipment.test.ts`. Modify `server/src/app.ts` (bootstrap, `PUT /api/settings`), `client/src/types.ts`, `client/src/api.ts`, `client/src/store.ts`.

**Interfaces — Produces:**
```ts
export type EquipmentProfile = { mode: 'gym' } | { mode: 'home'; items: Equipment[] };
// server/src/equipment.ts
export function parseProfile(v: unknown): EquipmentProfile | undefined; // undefined = invalid; unknown tags rejected; 'bodyweight' removed from items (always available)
// client/src/equipment.ts
export function available(equipment: Equipment[], profile: EquipmentProfile | null): boolean;
```
`available`: profile `null` or `gym` → true; `home` → every tag is `bodyweight` or in `items`; an exercise with no tags (personal) → true. Stored in `user_settings` key `equipment` (JSON). Bootstrap: `settings.equipment: EquipmentProfile | null` (null = never chosen). `PUT /api/settings` accepts `restSeconds` and/or `equipment` (each optional, at least one; an invalid profile → 400 `matériel invalide`); it returns both.

- [ ] **Step 1: Failing tests:** server — a member's profile is saved and read back, is per member, invalid tags are refused, `restSeconds` alone still works as before; client — `available` for: null profile, gym, home with nothing (bodyweight entry true, dumbbell entry false), home with dumbbells+bench (`['dumbbells','bench']` true, `['barbell','bench']` false), personal exercise with `[]` true (Review Focus 3).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** both suites and typecheck — PASS. **Step 5: Commit** `Equipment profile per member`.

### Task 7: Exercise screen, picker and equipment choice (client)

**Files:** Modify `client/src/screens/Exercises.tsx`, `client/src/screens/Workouts.tsx` (the exercise picker of the editor), `client/src/screens/Settings.tsx`, `client/src/anim/ExerciseAnim.tsx` (or the thumbnail component), `client/src/index.css`. Create `client/src/library.ts`, `client/src/library.test.ts`, `client/src/components/ExerciseFilter.tsx`, `client/src/components/EquipmentChoice.tsx`.

**Interfaces — Produces:**
```ts
// library.ts
export const GROUP_LABELS: Record<MuscleGroup, string>;  // French labels of Global Constraints
export const EQUIPMENT_LABELS: Record<Equipment, string>;
export interface LibraryFilter { query: string; group: MuscleGroup | null; mineOnly: boolean }
export function filterExercises(all: Exercise[], f: LibraryFilter, profile: EquipmentProfile | null): Exercise[];
```
`filterExercises`: query matches the name without case or accents ("developpe" finds "Développé couché"), every word of the query must match; `group` keeps that group (personal exercises have none and are kept only when `group` is null); `mineOnly` keeps `available` ones. Order: personal exercises first, then the catalogue by group order then name.

Screens:
- `ExerciseFilter` (shared by the Exercises screen and the picker): a search field, the groups as one horizontally scrollable row of chips ("Tous" first), and a switch "Mon matériel" (on by default once a profile exists; hidden while the profile is null). Filter state lives in the screen, not in the store.
- Exercises screen: the filter, then "Mes exercices" (when there are any) and the catalogue grouped under group headings; each row: figure thumbnail or the plain tile, name, muscles. A count line "N exercices". Empty result: "Aucun exercice ne correspond." plus, when `mineOnly` hides some, a button "Voir aussi hors de mon matériel (N)" that turns the switch off (Review Focus 3).
- Plain tile (exercise without figure or photo): the same box as a figure, neutral, showing the group label in small muted capitals. No icon, no colour.
- Catalogue read-only sheet: add the group and the equipment as a line of small neutral tags under the name.
- Picker in the workout editor: the same filter above the list; an exercise already in the workout stays selectable. Exercises of the workout that are outside the member's equipment show normally (Review Focus 4).
- `EquipmentChoice`: two large choices, "Salle de sport" ("Tout le matériel d'une salle, rien à cocher.") and "À la maison" ("Coche ce que tu as."); the second opens the checklist of the 13 tags other than `bodyweight`, as large tappable rows, with "Poids du corps" shown as always included. Saved at each change. Used in Settings (section "Matériel", above Garmin) and once as a card at the top of the Exercises screen while the profile is null ("Dis-nous ce que tu as, on te montre ce qui te va.").

- [ ] **Step 1: Failing tests** `library.test.ts`: accents and case; two-word query; group filter drops personal ones; `mineOnly` with a home profile; ordering; labels exist for every group and tag.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** the logic, then the screens. **Step 4: Run** client tests, typecheck, build — PASS.
- [ ] **Step 5: Commit** `Exercise library: search, groups, my equipment; equipment choice`.

### Task 8: Real run

- [ ] **Step 1: Trial on production data.** Copy `~/backups/trainerr/trainerr-pre-accounts-2026-12-14.db` to a scratch folder, open it with this branch's `openDb` twice (Node 26 in Docker) and report: sessions, sets, XP sum, Garmin links, workout items and schedule identical before and after; the 24 built-ins keep their ids and have slugs; no personal exercise was created; catalogue size; second open identical. Never touch the running `trainerr` container or its volume.
- [ ] **Step 2: Browser, phone first** (375×812, then 1280×800; `none` mode is enough, plus one `oidc` check that a second member has their own profile; method and throwaway provider as in the earlier browser passes): the equipment card and both choices, the checklist, the Exercises screen with search ("developpe", "curl"), each group chip, the switch on and off, the empty state and its button, a catalogue sheet with tags, a plain tile, the picker in the workout editor adding a gym exercise and a home one, a run with an exercise that has no figure, Settings → Matériel. Criteria: no horizontal page scroll (the chip row scrolls inside itself), nothing cut, 44 px targets, the list of ~150 stays smooth. Screenshots (deviceScaleFactor 2) to a scratch `shots/` folder. Fix what fails; list every problem found.
- [ ] **Step 3: Run** `npm test`-equivalent (server incl. `src/catalog`, client), typecheck, build — PASS. **Step 4: Commit** any fix.
