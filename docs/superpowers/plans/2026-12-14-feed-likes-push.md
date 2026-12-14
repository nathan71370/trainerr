# Feed, Likes, Members and Notifications Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Members see each other's finished sessions in a feed, like them with a dumbbell, browse each other's page, and get one push notification per finished session, configurable per member.

**Architecture:** Everything social lives in new server modules (`feed.ts`, `likes.ts`, `members.ts`, `push.ts`, `records.ts`) wired into `createApp`, and is available only when `auth.mode === 'oidc'` (404 `indisponible` otherwise; the client hides it). Records are computed once when a session is saved and stored on the session row. Web Push goes through an injected `PushSender` so tests never touch the network; the real one wraps the `web-push` package with VAPID keys kept in the database.

**Tech Stack:** Hono 5, `node:sqlite`, `web-push` (latest stable major — check with `npm view web-push version`), React 19 + Zustand, Inkrr, hand-written service worker (`client/public/sw.js`).

**Spec:** `docs/superpowers/specs/2026-12-14-members-feed-ai-design.md`, section "3. Feed, likes, notifications".

## Global Constraints

- Production runs this code on real data: schema changes only in `migrate()` (`server/src/db.ts`), one-time data steps in `runDataMigrations` (`server/src/migrations.ts`) with a `migrated:<id>` marker, idempotent, in a transaction. No id changes.
- Social routes (feed, likes, member pages, push) answer 404 `{error:'indisponible'}` when `auth.mode === 'none'`; the client shows none of it in that mode and the tab bar is unchanged there.
- A member may read every member's sessions, stats and programme (spec: everything about training is visible) but may write only their own data. Settings, push subscriptions, MCP tokens and Garmin links are never readable by another member. Ownership failures → 404.
- Notifications: at most one push per finished session per recipient device; never on an idempotent replay (the 200 path of `POST /api/sessions`); never for a session whose `finishedAt` is more than 12 hours before it is saved; the sender never receives their own; likes: at most one push per liker per session, ever (unlike then like again sends nothing).
- A failing or slow push service must never fail or delay the HTTP response: sending happens after the response, errors are caught and logged without the endpoint URL or keys.
- Never log, return or expose another member's push endpoint or keys. The VAPID private key never leaves the server.
- Phone first: design and check at 375 px, then 1280×800. Tap targets ≥ 44 px. Build target es2019; no `:has`, container queries or CSS nesting; no class named `.pop`, `.last` or `.sheet`. Icons are inline SVG paths in the existing style (20×20, stroke `currentColor`, 1.6).
- Colour: the liked dumbbell is filled with `--score` (the app's only colour, "what is earned"); nothing else new is coloured.
- Interface text in French, informal "tu", curly apostrophes; code, comments, commits in English. Public repository: nothing personal (no names, hostnames, e-mail addresses), including in tests and VAPID defaults.
- Commit on the local branch after each task, message ending with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`. Never push.
- Node 26 through Docker: server `docker run --rm --user $(id -u):$(id -g) -e HOME=/tmp -v "$PWD":/app -w /app/server node:26-bookworm-slim sh -c 'node --test --experimental-strip-types src/*.test.ts src/catalog/*.test.ts'`; client `-w /app`, `npm test --workspace client`; `npm run typecheck`; `npm run build`. All green at the end of each task. Installing a dependency: same image, `-w /app`, `npm install <pkg> --workspace server`.

## Review Focus

1. A session resent by the client after a lost answer (same `startedAt`): saved once, one feed card, no second push, records not recomputed.
2. A member with no session, no like and no subscription: feed, members list, member page and settings all render with sensible empty states.
3. A push subscription that the push service reports gone (404/410), or a service that times out: the subscription is deleted (gone) or kept (timeout), the save still answers 201, other recipients still get theirs.
4. The same browser used by two members one after the other (shared tablet): signing in as the second member must not leave the device subscribed for the first (endpoint is unique: the subscription moves to the member who enables it last).
5. An old session saved late (offline for a day), or a history upload: appears in the feed at its real date, sends no push.

---

### Task 1: Records on sessions and the feed route

**Files:** Create `server/src/records.ts`, `server/src/records.test.ts`, `server/src/feed.ts`, `server/src/feed.test.ts`. Modify `server/src/db.ts` (column `sessions.records INTEGER NOT NULL DEFAULT 0`), `server/src/migrations.ts` (backfill, marker `migrated:session-records`), `server/src/app.ts` (save path, routes).

**Interfaces — Produces:**
```ts
// records.ts — uses performed/compareSets/bestOf/keyOf from weekly.ts (export them if needed)
export function sessionRecords(db: DatabaseSync, sessionId: number): number;
// number of exercises of the session whose best performed set beats the member's best over all their
// sessions finished earlier (finished_at, then id); an exercise with no earlier history is not a record.
// feed.ts
export interface FeedItem { id: number; member: { id: number; name: string; level: number }; workoutName: string;
  date: string; finishedAt: number; durationSeconds: number; setsDone: number; volume: number; xp: number;
  records: number; likes: number; liked: boolean; mine: boolean }
export function feedPage(db: DatabaseSync, viewerId: number, opts: { before?: number; limit?: number }): { items: FeedItem[]; next: number | null };
// newest first by finished_at then id; limit default 20, max 50; `next` = finished_at to pass as `before`, null at the end.
// volume = sum of reps × weight over performed sets (0 for time or bodyweight sets). likes/liked are 0/false until Task 2 adds the table (write the query so Task 2 only fills them).
```
Routes: `GET /api/feed?before=&limit=` → `feedPage` for `me(c)`. `POST /api/sessions` stores `records` on the 201 path only. `sessionSummary` and `GET /api/sessions/:id` gain `records` and `member: {id, name}`.

- [ ] **Step 1: Failing tests** `records.test.ts`: first ever session → 0; heavier weight → 1; same weight more reps → 1; longer time on a timed exercise → 1; equal → 0; another member's better set does not count; two exercises beaten → 2. `feed.test.ts` (with `setupMembers()` from `app.test.ts`, export it or move it to a small test helper): two members' sessions interleaved by time; pagination with `before` returns no duplicate and ends with `next: null`; `mine`; `none` mode → 404; a replayed save (Review Focus 1) yields one item and unchanged `records`; a late save keeps its real `finishedAt` position (Review Focus 5). Migration test: a database with sessions and no `records` column gets the column and the backfill equals `sessionRecords` computed chronologically; second run changes nothing.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** full server suite and typecheck — PASS.
- [ ] **Step 5: Commit** `Feed of finished sessions, records marked at save`.

### Task 2: Likes

**Files:** Create `server/src/likes.ts`, `server/src/likes.test.ts`. Modify `server/src/db.ts` (table `session_likes (session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL, PRIMARY KEY (session_id, user_id))`), `server/src/feed.ts`, `server/src/app.ts`.

**Interfaces — Produces:** `PUT /api/sessions/:id/like` → `{likes, liked: true, first: boolean}` (idempotent; own session → 400 `pas sur ta propre séance`; unknown session → 404); `DELETE /api/sessions/:id/like` → `{likes, liked: false}`; `GET /api/sessions/:id/likes` → `[{id, name}]` oldest first. `GET /api/sessions/:id` gains `likes`, `liked`. `likeSession(db, sessionId, userId, now): { likes: number; first: boolean }` — `first` is true only the first time this member ever likes this session (kept in table `like_pushes (session_id, user_id, PRIMARY KEY)` so an unlike/like does not reset it); Task 4 uses it.

- [ ] **Step 1: Failing tests:** like, like again (same count), unlike, like again (`first` false); own session refused; count and `liked` per viewer in the feed and the detail; likers list; deleting the session removes its likes; `none` mode → 404.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS. **Step 5: Commit** `Likes on sessions`.

### Task 3: Members list and member page (server)

**Files:** Create `server/src/members.ts`, `server/src/members.test.ts`. Modify `server/src/app.ts`.

**Interfaces — Produces:**
```ts
export interface MemberCard { id: number; name: string; level: number; sessions: number; weekSessions: number; streakWeeks: number }
export function memberCards(db: DatabaseSync, date: string): MemberCard[]; // date = client's local YYYY-MM-DD
export function streakWeeks(dates: string[], today: string): number;
// weeks are Monday–Sunday on local_date; the streak counts consecutive weeks with ≥ 1 session ending at the
// current week, or at last week when the current one has none yet; 0 otherwise.
```
Routes: `GET /api/members?date=` returns `MemberCard[]` (existing fields kept; sorted by `weekSessions` desc, then name); `GET /api/members/:id?date=` → `{ member: MemberCard, profile: <same shape as bootstrap profile>, recentSessions: <session summaries, 20 newest> }`; `GET /api/members/:id/stats?from=&to=&date=` → `statsSummary` for that member (same validation as `/api/stats`). Unknown member → 404. All three 404 in `none` mode except `GET /api/members`, which keeps today's behaviour (the Welcome screen uses it).

- [ ] **Step 1: Failing tests:** `streakWeeks` (empty; only this week; this + last two; gap; nothing this week but last week counts; a Sunday/Monday boundary; year boundary); cards for two members; member page of another member; stats of another member equal that member's own `/api/stats`; a member with nothing (Review Focus 2).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS. **Step 5: Commit** `Members list and member page`.

### Task 4: Web Push (server)

**Files:** Create `server/src/push.ts`, `server/src/push.test.ts`, `server/src/webPush.ts` (the only file importing `web-push`). Modify `server/src/db.ts` (table `push_subscriptions (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), endpoint TEXT NOT NULL UNIQUE, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at INTEGER NOT NULL)`), `server/src/app.ts` (`AppOptions.push?: PushSender`, bootstrap, routes, hooks in the save and like paths), `server/src/index.ts`, `server/package.json`, `README.md` (one paragraph + `VAPID_SUBJECT` in the configuration table).

**Interfaces — Produces:**
```ts
export interface PushMessage { title: string; body: string; url: string; tag: string }
export interface PushTarget { endpoint: string; p256dh: string; auth: string }
export interface PushSender { publicKey: string; send(to: PushTarget, msg: PushMessage): Promise<'ok' | 'gone' | 'failed'> }
export interface NotificationPrefs { sessions: 'all' | number[]; likes: boolean } // default { sessions: 'all', likes: true }
export function parsePrefs(v: unknown): NotificationPrefs | undefined;
export function notifySessionFinished(db, push: PushSender, sessionId: number, now: number): Promise<void>;
export function notifySessionLiked(db, push: PushSender, sessionId: number, likerId: number): Promise<void>;
// webPush.ts
export function webPushSender(db: DatabaseSync, subject: string): PushSender; // VAPID pair generated once, kept in the global `settings` table (keys `vapid:public`, `vapid:private`); 10 s timeout; 404/410 → 'gone'
```
Texts: session → title `Trainerr`, body `<Name> a terminé <Workout> · <N> min · <S> séries` (`série` when 1), url `/?session=<id>`, tag `session-<id>`; like → body `<Name> a aimé ta séance <Workout>`, url `/?session=<id>`, tag `like-<id>-<likerId>`. `VAPID_SUBJECT` env, default `APP_URL` when set, else `https://localhost`. In `index.ts` the sender is created only in `oidc` mode.

Routes (404 in `none` mode or without a sender): `POST /api/push/subscriptions {endpoint, keys: {p256dh, auth}}` (endpoint must be an `https:` URL ≤ 2000 chars; upsert on endpoint, moving it to the caller — Review Focus 4; max 10 per member, oldest dropped) → 204; `DELETE /api/push/subscriptions {endpoint}` (only the caller's) → 204; `POST /api/push/test` sends "Les notifications marchent." to the caller's devices → `{sent: n}`. Bootstrap: `push: { publicKey } | null`, `settings.notifications: NotificationPrefs`. `PUT /api/settings` accepts `notifications` (invalid → 400 `notifications invalides`; member ids that do not exist are dropped).

Hooks: after the 201 of `POST /api/sessions`, when `now - finishedAt <= 12 h`: `notifySessionFinished` (not awaited, `.catch` logged). After a like with `first === true`: `notifySessionLiked` when the owner's prefs have `likes`.

- [ ] **Step 1: Failing tests** with a fake `PushSender` recording calls: three members, B and C subscribed → A's save notifies B and C once each, not A; replay sends nothing (Review Focus 1); `finishedAt` 13 h old sends nothing (Review Focus 5); C's prefs `sessions: [B]` → not notified for A; exact body text incl. singular; 'gone' deletes that subscription and the others still receive; a sender that throws or returns 'failed' keeps the subscription and the save still answers 201 (Review Focus 3); like → owner notified once, unlike/like again nothing, `likes: false` nothing; subscription upsert moves the endpoint between members (Review Focus 4); another member cannot delete my subscription; bootstrap never contains endpoints; `none` mode → 404 and `push: null`. `webPush.ts`: the key pair is generated once and reused on a second call (no network in tests).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** full suite, typecheck, build — PASS. **Step 5: Commit** `Web Push: subscriptions, preferences, one notification per finished session`.

### Task 5: Feed tab and likes (client)

**Files:** Create `client/src/screens/Feed.tsx`, `client/src/components/SessionSets.tsx` (extracted from `History.tsx`, which then uses it), `client/src/components/LikeButton.tsx`, `client/src/feed.ts`, `client/src/feed.test.ts`. Modify `client/src/App.tsx`, `client/src/store.ts`, `client/src/api.ts`, `client/src/types.ts`, `client/src/screens/History.tsx`, `client/src/index.css`.

**Interfaces — Produces:** `Screen` gains `{ name: 'feed'; tab?: 'feed' | 'members' | 'mine'; session?: number }` and `{ name: 'member'; id: number }` (Task 6 renders it). `feed.ts`: `mergePage(items: FeedItem[], page: FeedItem[]): FeedItem[]` (append without duplicates, order kept), `applyLike(items, id, liked): FeedItem[]` (optimistic count ±1), `relativeDay(date: string, today: string): string` ("Aujourd’hui", "Hier", else `lun. 12 déc.`).

Screens:
- Tab bar in `oidc` mode: the "Historique" tab becomes "Fil" (same position, new icon: two overlapping cards or a pulse line — pick one in the existing icon style). The Fil screen has a three-way segmented control at the top: "Fil" · "Membres" (Task 6; render a placeholder until then) · "Moi" (the existing History screen, unchanged, embedded). In `none` mode nothing changes.
- Feed list: cards newest first, "Charger la suite" button at the end while `next` is not null (no infinite scroll), pull nothing automatically. Card: member name and "niv. N" · relative day; workout name large; one line "42 min · 21 séries · 3 450 kg · +260 XP" (volume omitted when 0); a "Record" mark (text tag, with the count when > 1) when `records > 0`; the like button at the right. Tapping the card expands the sets inline with `SessionSets` (loaded with `api.session(id)`), tapping again collapses. Tapping the member name goes to `{ name: 'member', id }`.
- `LikeButton`: dumbbell icon, outline when off, filled `--score` when on, count next to it (hidden when 0); 44 px target; disabled on your own session (shows the count only); optimistic with rollback on failure. Tapping the count opens the list of likers (Inkrr dialog, names only).
- Empty feed: "Personne n’a encore terminé de séance. À toi d’ouvrir le bal." Loading and error states in the style of the other screens.
- When the screen is opened with `session` set (deep link, Task 7), that session is fetched and shown expanded at the top, even if it is not in the first page.

- [ ] **Step 1: Failing tests** `feed.test.ts` for the three pure functions (duplicates across pages; like on/off never below 0; today/yesterday/other, year boundary).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement**, then look at it in a browser at 375×812 and 1280×800 (two members through a throwaway local OIDC provider, never the real one). **Step 4: Run** client tests, typecheck, build — PASS.
- [ ] **Step 5: Commit** `Feed tab with dumbbell likes`.

### Task 6: Members and member page (client)

**Files:** Create `client/src/screens/Members.tsx`, `client/src/screens/Member.tsx`. Modify `client/src/screens/Feed.tsx` (segment), `client/src/screens/Stats.tsx` (optional `memberId` prop: fetches `/api/members/:id/stats`, hides nothing else), `client/src/App.tsx`, `client/src/api.ts`, `client/src/types.ts`, `client/src/index.css`. Reuse the read-only programme view and "Copier ce programme" that `Welcome.tsx` already has (extract a shared component if it is inline there).

Screens:
- Members list: one row per member (44 px+): name, "niv. N", "3 séances cette semaine" (or "Pas encore cette semaine"), streak "5 semaines d’affilée" when ≥ 2. You are in the list, marked "toi". Tapping opens the member page.
- Member page: back to the list; header with name, level and XP bar (same component as the profile on the home screen); segmented "Séances" (recent sessions as feed cards, with likes) · "Stats" (the Stats screen for that member, period selector included) · "Programme" (read-only, with "Copier ce programme" asking to confirm since it replaces nothing but adds workouts — keep today's copy behaviour and wording). Your own page shows the same, without the copy button.
- Empty states for a member without sessions or programme (Review Focus 2).

- [ ] **Step 1: Implement**, look at it at 375×812 and 1280×800 with two members, one of them empty. **Step 2: Run** client tests, typecheck, build — PASS. **Step 3: Commit** `Members list and member page`.

### Task 7: Notifications on the device (client + service worker)

**Files:** Create `client/src/push.ts`, `client/src/push.test.ts`, `client/src/components/NotificationSettings.tsx`. Modify `client/public/sw.js`, `client/src/screens/Settings.tsx`, `client/src/main.tsx` or `App.tsx` (deep link), `client/src/api.ts`, `client/src/types.ts`, `client/src/store.ts`.

**Interfaces — Produces:** `push.ts`: `pushSupport(): 'ok' | 'needs-install' | 'unsupported'` (`needs-install` = iOS Safari not in standalone mode), `keyToBytes(base64url: string): Uint8Array`, `enablePush(publicKey): Promise<'on' | 'denied' | 'failed'>`, `disablePush(): Promise<void>`, `isPushOn(): Promise<boolean>`, `sessionFromLocation(search: string): number | null`.

- Service worker: `push` event → `showNotification(title, { body, tag, data: { url }, icon: '/icons/icon-192.png', badge: <existing monochrome icon if there is one> })`; a payload that does not parse shows nothing broken (generic "Trainerr" notification). `notificationclick` → close, focus an open window and `postMessage({ type: 'open', url })`, else `clients.openWindow(url)`. Bump the cache name. The fetch rules stay as they are.
- App: on load and on the `open` message, `?session=<id>` goes to `{ name: 'feed', session: id }` and the query string is removed from the address bar.
- Settings → "Notifications" (only in `oidc` mode with `boot.push`): a switch "Sur cet appareil" (asks permission on tap; `denied` → "Les notifications sont bloquées pour ce site dans ton navigateur."; `needs-install` → "Sur iPhone, ajoute d’abord Trainerr à l’écran d’accueil (Partager → Sur l’écran d’accueil), puis reviens ici."; `unsupported` → one sentence); then "Un membre termine une séance": "Tous" / "Seulement certains" with one switch per other member; "Quelqu’un aime ma séance" switch; a "Tester" button (calls `/api/push/test`) shown when on. Preferences are saved at each change and apply to all the member's devices; say so in one line.
- When the member signs out or another member signs in on the same browser, nothing special: enabling moves the endpoint (server rule).

- [ ] **Step 1: Failing tests** `push.test.ts`: `keyToBytes` on a known vector, `sessionFromLocation` (`?session=12`, junk, none), `pushSupport` with stubbed globals.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** In the browser: check the service worker handlers by delivering a push through the Chrome DevTools Protocol (`ServiceWorker.deliverPushMessage`) and a click, at 375 px. **Step 4: Run** client tests, typecheck, build — PASS.
- [ ] **Step 5: Commit** `Notifications: device switch, preferences, service worker push`.

### Task 8: Real run

- [ ] **Step 1: Trial on production data.** Copy `~/backups/trainerr/trainerr-pre-accounts-2026-12-14.db` to a scratch folder outside the repository, open it twice with this branch's `openDb` (Node 26 in Docker) and report counts only: sessions, sets, XP sum, Garmin links, workout items, schedule, exercises identical before/after; every session has a `records` value and the number of sessions with records; the three new tables exist and are empty; second open identical; integrity and foreign-key checks clean. Never touch the running `trainerr` container or its volume; never print rows.
- [ ] **Step 2: Browser, phone first** (375×812, then 1280×800), `oidc` mode with a throwaway local provider and three members with demo names, fresh scratch data: A finishes a session with a record; B sees it in the feed, likes it, opens the likers list, opens A's page (sessions, stats, programme, copy); C has nothing (empty states); the Fil / Membres / Moi segments; "Charger la suite" with more than 20 sessions; a deep link `/?session=<id>`; Settings → Notifications in every state reachable in Chromium, a real subscription against the fake push endpoint if feasible, otherwise the CDP delivery of Task 7; `none` mode: no Fil tab, Historique unchanged. Criteria: no horizontal scroll, nothing cut, 44 px targets, no console errors. Screenshots (deviceScaleFactor 2) to a scratch `shots/` folder. Fix what fails; list every problem.
- [ ] **Step 3: Run** server suite, client tests, typecheck, build — PASS. **Step 4: Commit** any fix.
