# Trainerr for several members: accounts, exercise library, activity feed, AI coach

Date: 2026-12-14. Status: waiting for approval.

## Intent

Trainerr was built for one person training at home. It becomes an app for a small
group of friends: each one signs in, has their own programme and history, sees
what the others do, and gets help from an AI to build a programme and read their
progress. The point is motivation: seeing the others train, being seen, and
getting a programme that fits your own equipment even when it is not the
owner's dip station and dumbbells.

## Goals

1. **Accounts.** Sign-in through an OIDC provider. Every piece of personal data
   belongs to one member.
2. **Exercise library.** About 150 exercises shared by everyone, filed by muscle
   group and by equipment.
3. **Activity feed.** Finished sessions of all members, a like on each (a
   dumbbell, not a heart), a push notification when a member finishes a
   session, configurable by each member.
4. **AI coach.** Two actions: build a programme, analyse performance. Nothing is
   written to a programme without the member's approval.

## Non-goals

- A free chat with the AI. May come later.
- Comments on activities, direct messages, challenges, leaderboards beyond the
  member list.
- Privacy levels: among members, everything about training is visible.
- Translating the interface (it stays in French).
- Animated figures for every new exercise.
- Admin tools: removing a member, deleting someone's data.
- Importing activities from Garmin (the link only uploads, as today).
- Deploying, opening the app to the Internet, pushing to the remote. All of this
  is done later with the owner, outside a workout.

## Anti-goals

- An existing install loses data or stops working without OIDC.
- A member can read or change another member's programme, settings, API key or
  Garmin link through the API.
- A session is saved twice, sent to Garmin twice, or notified twice.
- Notification noise: one push per finished session, never per exercise or set.
- The AI changes a programme on its own.
- Anything personal (names, e-mail addresses, hostnames) lands in this public
  repository.

## Constraints

- Public repository: the app must stay usable by a stranger with
  `docker compose up`, without any identity provider.
- Same stack: Vite + React 19 + Zustand, Hono + `node:sqlite`, one container.
  Inkrr design system, charts and icons home-made.
- The main device is an old Android tablet: build target es2019, no recent CSS
  features, light pages. Check at 375 px wide too.
- The server runs in UTC; the local date comes from the client (`?date=`).
- Existing data is changed only through migrations (`db.ts` `migrate`, and
  `migrations.ts` with a `migrated:<id>` marker).
- Dependency versions: current LTS or latest stable major.
- Code, comments, commits in English. Interface text in French.

## Approaches

**Accounts**

- *Chosen: one database, an owner on each personal row, OIDC optional.* Simple
  queries for the feed and for comparing members; the single-user install keeps
  working.
- One database per member: isolation for free, but every social feature would
  have to open several databases. Rejected.
- OIDC mandatory: simpler code, but breaks the public promise. Rejected.

**Exercise library**

- *Chosen: a curated catalogue of about 150 entries written for this app*, in
  French, with consistent names, muscle groups and equipment tags.
- Importing an open dataset (800+ entries with photos): English only, many
  near-duplicates, photos that clash with the animated figures. Rejected.

**Notifications**

- *Chosen: Web Push.* The app is already an installable PWA with a service
  worker; nothing to install for the friends.
- Telegram or Gotify: only the owner has them. Rejected.

**AI**

- *Chosen: each member brings their own key*, encrypted on the server, two
  fixed actions with structured answers. Decided with the owner.
- One shared key paid by the owner, or a chat: not for now.

## Design

Four milestones, delivered in this order. Each one leaves the app working and
tested.

### 1. Accounts

**Modes.** `AUTH_MODE=none` (default) or `oidc`.

- `none`: today's behaviour. One implicit member (the *local member*, id 1), no
  sign-in screen. Feed, member list and notifications are hidden (nobody to
  share with). The library and the AI are available.
- `oidc`: sign-in with the `oidc-app-auth` package (Hono adapter, routes
  `/auth/login`, `/auth/callback`, `/auth/logout`, encrypted session cookie),
  installed from its tag archive, as in the owner's other apps. Variables:
  `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `APP_URL`,
  `OIDC_SCOPES` (default `openid profile email groups`). Every `/api/*` route
  needs a session except `/api/health`. Static files, the manifest, the service
  worker and the offline page stay reachable without a session. A 401 from the
  API sends the client to `/auth/login`. `/mcp` keeps its bearer token.

Who may sign in is decided by the identity provider. Anyone who signs in
becomes a member.

**Members.** New table `users`: id, `oidc_sub` (unique, null for the local
member), display name (from the `name` claim, editable in Settings), `is_admin`
(group `admin` in the `groups` claim, refreshed at each sign-in), created_at.
The e-mail address is not stored.

**Claiming the existing data.** The migration creates member 1 and gives it
everything that exists. In `oidc` mode, the first sign-in by an account of the
`admin` group, while member 1 has no `oidc_sub`, takes over member 1. Every
other sign-in creates a new member. *(My call. Alternative considered: an
`OWNER_SUB` variable; more to configure for the same result.)*

**What becomes personal** (a `user_id` on the row, or through its parent):

| Data | Change |
|---|---|
| `workouts`, `workout_items` | `workouts.user_id` |
| `schedule` | key becomes (user_id, weekday) |
| `sessions`, `session_sets` | `sessions.user_id` |
| rest time and other preferences | new `user_settings` (user_id, key, value); `settings` keeps install-wide values and migration markers |
| custom exercises | `exercises.user_id`; catalogue entries have none |
| uploaded media | belongs to the exercise's owner; any member may view it |
| Garmin link | one token folder per member (`/data/garmin/<userId>`); the existing token moves to member 1; each member may link their own account |
| XP, level, stats, weekly review | computed per member |

Every write checks ownership on the server. Reading another member's sessions,
stats and programme is allowed (see milestone 3); reading their settings, key
or Garmin status is not.

**A new member's first screen.** No programme yet. Three ways in: build one
with the AI (milestone 4; shown once it exists), copy the programme of another
member, or start empty in the editor. *(Copying a member's programme is my
proposal: cheap, and the natural thing between friends.)* The built-in A/B/C
programme is still seeded on a fresh install for member 1 only.

**MCP.** One token per member (decided by the owner). Settings → MCP: create
a token, shown once, stored hashed, revocable. `/mcp` with that bearer reads
that member's data only. The `MCP_TOKEN` variable keeps working and reads
member 1, so the existing client is not cut off and `none` mode is unchanged.

### 2. Exercise library and equipment

**Catalogue.** A data file on the server, about 150 entries. Each entry: a
stable English `slug`, French name, primary muscle group, secondary muscles
(text), equipment tags, mode (reps / time), weighted, unilateral, instructions
in the tone of the existing ones (how to place yourself, what to feel, the
usual mistake), optional `anim`.

Muscle groups: chest, back, shoulders, biceps, triceps, forearms, quadriceps,
hamstrings, glutes, calves, core, full body.

Equipment tags: bodyweight, dumbbells, barbell, EZ bar, bench, pull-up bar, dip
station, resistance bands, kettlebell, ab wheel, cable machine, selectorised
machines, Smith machine, leg press. An exercise lists everything it needs.

Coverage wanted: for each muscle group, several choices at home with little
equipment and the classic gym movements (bench press, squat, deadlift, lat
pulldown, cable rows, leg press, leg curl and extension, pec deck, cable
pushdowns…). The exact list is left to the builder.

**Sync.** At start-up the catalogue is upserted by `slug` (new unique column on
`exercises`). A migration gives a slug to the current built-in exercises so
that history and programmes stay attached. The catalogue text of those entries
is the text they are seeded or migrated with today, so an untouched row matches
exactly.

Built-in rows can be edited today. Nothing the owner changed may be lost: a
built-in row that no longer matches its catalogue entry (different name, notes
or figure, or an uploaded photo) becomes member 1's edited version of that
entry, with its programme items and history still attached.

**Garmin.** Today the Garmin exercise is derived from the figure. The two are
separated: a catalogue entry carries its own optional Garmin category and
name. The current exercises keep the mapping they have. New entries get one
only when it is in the list already known to be accepted; the others go up as
the generic exercise, as custom exercises do today. A reused figure never
decides the Garmin label. A member edits a catalogue exercise exactly as today (name, instructions,
figure, photo), but the change is theirs alone: the other members keep the
original. For that member the edited version takes the place of the original
everywhere (library, programme, history, stats), and "Restore the original"
undoes it. How this is stored (a personal copy with items and history
re-pointed, or a per-member override) is left to the builder. Custom exercises are
visible to their owner only, except through sessions and programmes shown to
others, where their name appears.

**Figures.** An entry reuses an existing animated figure when the movement is
the same or very close. Otherwise it shows a plain tile with the muscle group.
New figures are not part of this work.

**Equipment profile.** Per member, in Settings and asked once on first use:
- *Gym*: everything is available, nothing else to enter.
- *Home*: a checklist of the tags above (bodyweight always on).

It is the default filter of the library and an input of the AI.

**Exercises screen.** Search by name, filter by muscle group, toggle "my
equipment only" (on by default), personal exercises in their own group. The
exercise picker of the programme editor gets the same search and filters. No
scroll-heavy tricks: a plain list that stays quick on the tablet.

### 3. Feed, likes, notifications (`oidc` mode only)

**Feed.** New tab. Finished sessions of all members, newest first, loaded by
pages. One card: member name and level, workout name, date, duration, sets
done, total volume, XP, and a "record" mark when the session beat a personal
best on an exercise (heaviest weight, or most reps at the same weight, or
longest time). Tapping opens the session in the existing detail screen,
read-only.

**Like.** A dumbbell icon on each card and in the session detail: outline when
off, filled in the accent colour when on, with the count; a long press or tap
on the count lists who. One like per member per session, removable. No like on
your own session. Table `session_likes` (session_id, user_id, created_at).

**Members.** A list (name, level, sessions this week, current streak in weeks)
and a member page: level and XP, recent sessions, the Stats screen for that
member, their programme read-only with "Copy this programme".

**Notifications.** Web Push with VAPID keys, generated at first start and kept
in the data volume. Table `push_subscriptions` (user_id, endpoint unique, keys,
created_at); a subscription the push service reports gone is deleted.

Settings → Notifications, per member:
- on / off for this device (asks the browser permission; explains the
  "install on the home screen first" step on iPhone);
- "a member finished a session": all, or chosen member by member;
- "someone liked my session": on / off.

Default once a device is enabled: all members on, likes on.

Sent when a session is saved for the first time (not on an idempotent replay,
not for a session finished more than 12 hours
before it is saved): "*Name* a terminé *Séance A* · 42 min · 21 séries". The
push opens the session in the feed. The sender never receives their own. Likes
are grouped: at most one push per liker per session.

### 4. AI coach

**Key.** Settings → IA, per member: provider (Anthropic, or an
OpenAI-compatible endpoint with its base URL), model, key. The key is encrypted
with AES-256-GCM under a key derived from the `SECRET_KEY` variable, never sent
back to the client (only "a key is set"), deletable. Without `SECRET_KEY` the
AI section explains it is disabled. Limit: 30 requests per hour per member.
The owner's Globrr app (`server/src/ai`) is the reference for this part.

**What is sent.** Only the requesting member's training data: equipment
profile, the form, the relevant catalogue entries (slug, name, muscles, mode),
their programme and their history. No name, no e-mail, nothing about other
members.

**Build a programme.** A form: goal (muscle gain, strength, fat loss, general
fitness), level (beginner, intermediate, advanced), sessions per week (2 to
6), session length, equipment profile (pre-filled, editable for this request),
free text for limits and wishes ("fragile shoulder", "no legs on Friday").
With history available, a summary of the last 8 weeks is added.

The answer is structured: workouts (name, subtitle, warm-up, items with
exercise slug, sets, rep or time range), a weekly schedule, and a short
explanation. The server rejects unknown slugs and exercises outside the
equipment profile. No starting weights: the member sets them in the first
session.

Preview screen: the explanation, each workout as it will appear, "Regenerate"
with an optional remark ("fewer leg days"), then "Replace my programme" (asks
to confirm; past sessions keep their names) or "Add next to mine". After that
it is an ordinary programme, editable as today.

**Analyse performance.** A button on Stats and on the weekly review. Sent: the
programme, per-exercise history of the last 8 weeks (sets, reps, weights,
dates), weekly totals. The answer: a short summary, findings (progress,
plateau, regression, imbalance between muscle groups, recovery), and
suggestions, each one a concrete change with its reason: change a weight, a
number of sets or a range, swap, add or remove an exercise. Each suggestion has
"Apply" and "Ignore"; applying edits the programme through the same checks as
the editor.

The last analysis is stored (table `ai_reports`) and shown again without a new
request, with its date.

**Failure.** A refused key, a timeout or an unreadable answer gives a clear
message in French and changes nothing.

## Decided by the owner

- Friends sign in through his identity provider; data is per account; members
  see each other's performance.
- Feed with a notification when a member finishes a **session**, configurable
  per member; a like shown as a dumbbell.
- AI: two actions, approval before any change, one key per account, own data
  only, no chat for now.
- Equipment: "gym" must be one choice, without listing machines.
- Many more exercises in the database.
- One MCP token per account.
- Nothing is pushed for now.

## My calls (to check when reading)

- `AUTH_MODE=none` stays the default; social features hidden in that mode.
- First admin sign-in takes over the existing data.
- Each member can link their own Garmin account.
- Everything about training is visible among members; no private mode.
- New members start without a programme and may copy a member's.
- Editing a catalogue exercise changes it for that member only, with
  "Restore the original".
- The `MCP_TOKEN` variable stays valid for member 1.
- New exercises without a matching figure get a plain tile.
- Web Push; like notifications included, with their own switch.
- A "record" mark in the feed.
- Anthropic and OpenAI-compatible providers, as in Globrr.
- The last AI analysis is stored.
- `is_admin` only serves to claim the existing data. No admin screen, no
  removal of a member: someone who leaves is cut off at the identity provider
  and their past sessions stay in the feed.
- A built-in exercise the owner edited becomes his edited version of it.
- Garmin labels for new exercises only where already known to be accepted.

## Left to the builder

- Table and column details, route names, file layout.
- The exact list and wording of the catalogue entries.
- Prompt wording and the exact answer schema.
- Icons (dumbbell in two states), screen layouts within Inkrr, tab order.
- Web Push library choice and VAPID key storage.

## Verification

- Tests on the server for: the migration of an existing database (history,
  programme, XP, Garmin link intact for member 1), ownership checks on every
  write route, catalogue sync, likes, notification rules, key encryption, the
  validation of AI answers (fake model).
- A real browser run in both modes, at tablet and phone widths.
- Before any release: a copy of the production database, and a trial of the
  migration on that copy.

## Release (later, with the owner)

Not part of this work: declaring the app in the identity provider, setting the
stack variables (`AUTH_MODE`, `OIDC_*`, `APP_URL`, `SECRET_KEY`), opening the
host to the Internet, the uptime probe, updating the README.
