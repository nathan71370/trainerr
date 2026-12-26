# Body composition from a Renpho scale, next to the training

Date: 2026-12-26. Status: waiting for approval.

## Intent

A member who owns a Renpho body-composition scale (the owner has a MorphoScan
Nova, 8 electrodes, per-limb figures) wants to open Trainerr and see at once
whether their body is moving the right way, with their training in front of it
to understand what works. Today Trainerr knows one body weight per day and
nothing else about the body. The request was loose on purpose ("see my
progress, link it with my exercises, I don't really know"): the design below
is a proposal, not a list of things the owner dictated.

## Goals

1. **The measurements arrive by themselves.** A member links their Renpho
   Health account once in Settings; every weigh-in then shows up in Trainerr
   without any action, history included.
2. **Progress at a glance.** A "Corps" block in the Stats tab: weight, body
   fat, muscle, visceral fat, each with its trend over the period selected.
3. **Body in front of training.** Per zone (arms, trunk, legs): the muscle
   mass trend drawn above the weekly sets trained on that zone.
4. **The AI analysis reads it.** The existing analysis and weekly review get
   the body trends in their context and may comment on them.
5. **Readable from outside.** One more read-only MCP tool.

## Non-goals

- Reading the scale over Bluetooth, or through Home Assistant.
- Reading body fat from Google Health (the Google Health weight import stays
  as it is).
- Sending body composition to Garmin Connect.
- Other people of the same Renpho account (family members, sub-users): only
  the account's own user is read.
- Legacy "Renpho" app accounts and accounts that sign in with Google or Apple
  only: the unofficial cloud does not support them.
- Goals, targets, reminders to weigh in, notifications.
- Typing a body-fat value by hand.
- A statistical correlation figure (see anti-goals).
- Deploying and pushing: done with the owner, outside a workout.

## Anti-goals

- **Noise shown as signal.** Impedance figures move a lot from one day to the
  next (water, time of day, meals). A raw day-to-day delta, or a "correlation"
  computed on a handful of points, would look precise and mean nothing. Every
  figure shown is a smoothed trend; a trend with too few measurements says so
  instead of showing a number.
- **Any body figure visible to another member.** It stays as private as the
  body weight: never in the feed, member pages, ranking, copied programmes or
  push notifications.
- **A password that leaks.** Never logged, never returned by the API, never
  sent anywhere but the Renpho host.
- **Signing the member out of the phone app at every sync.**
- **A broken Renpho link that breaks Trainerr.** The cloud API is unofficial
  and may stop any day: when it does, the rest of the app must not notice, and
  the data already imported stays.

## Constraints

- Public repository: nothing personal in code, tests, fixtures or this
  document. Fixtures are invented values.
- The interface is French, phone first (375 px), then tablet. Inkrr design
  system, home-made SVG charts (`client/src/components/charts.tsx`), no chart
  library.
- One container, Hono + `node:sqlite`. The server's own `SECRET_KEY` must
  never change. No new runtime dependency is needed (AES is in `node:crypto`).
- `AUTH_MODE=none` (single member) must keep working.
- Schema changes go in `db.ts` (`CREATE TABLE IF NOT EXISTS`) and data changes
  in `migrations.ts`.

## Approaches

1. **Trainerr reads the Renpho cloud itself (chosen by the owner).** Same
   shape as the Google Health import that already exists. Everything the scale
   measures is available, per-limb figures included, and the training data is
   in the same database. Cost: depends on an unofficial, reverse-engineered API.
2. **Home Assistant as a relay.** An existing HA integration reads Renpho and
   HA pushes to Trainerr. Less code, but one more fragile link, per-limb
   history fits HA sensors badly, and it would only work for the owner, not
   for the other members.
3. **A separate app.** Clean, but it would have to fetch the sessions from
   Trainerr to compare, for two things the owner wants on one screen.

The owner also asked whether Google Health could provide everything: no. It
reliably carries weight and body-fat percentage only; muscle, visceral fat and
per-limb figures exist only in the Renpho cloud.

## Design

### The Renpho link (`server/src/renpho.ts`)

Modelled on `googleHealth.ts`: a service created in `createApp`, routes under
`/api/renpho`, a background beat, tests against a fake `fetch`.

What is known of the cloud, from reading four MIT-licensed open-source clients
(nothing was run against a real account yet):

- One host, `https://cloud.renpho.com`, POST only. Requests go to that host
  only, with a deadline.
- Every request body is `{"encryptData": base64(AES-128-ECB, PKCS7, JSON)}`;
  the `data` of every answer is encrypted the same way. The key is a fixed
  string embedded in every public client.
- Login: `renpho-aggregation/user/login` with e-mail and password in clear
  inside the encrypted body, plus `areaCode`, `appRevision`, `cellphoneType`,
  `systemType`, `platform`. Headers `appVersion` and `platform` on every call,
  then `token` and `userId`. `appVersion` must be sent and stay below 8.0.0.
  Success is code 101. The answer carries `token`, `id`, `expAt`. There is no
  refresh token: when the token is dead (401 / 403 / 40001), log in again.
- 8-electrode measurements: `RenphoHealth/scale/queryBodyCompositionMeasureData`,
  paged with `{pageNum, pageSize, userIds, tableName}`, newest first, no
  "since" parameter. Classic measurements:
  `RenphoHealth/scale/queryAllMeasureDataList` (oldest first), tables listed
  by `renpho-aggregation/device/count`.
- A measurement has `id`, `timeStamp` (Unix seconds, UTC), `timeZone`,
  `weight`, `bmi`, `bodyfat`, `water`, `protein`, `subfat`, `bone`,
  `fatFreeWeight`, `bmr`, `visfat`, `bodyage`, `muscle`, `sinew`. The
  8-electrode store adds `smmMass`, `smi`, `sinewRatio`, `bodyScore`, `whr`
  and, for each prefix `la`, `ra`, `t`, `ll`, `rl` (left arm, right arm,
  trunk, left leg, right leg): `{p}MuscleMass` and `{p}BodyFatMass` in kg.
- Rate limit: HTTP 429 with `Retry-After`.

Decisions:

- **Credentials.** The member types e-mail and password in Settings. Both are
  sealed with the server key box (like the AI keys and the Google token), as
  is the current session token. Available only when the key box exists
  (`SECRET_KEY` set); otherwise the Settings block explains it is not set up.
  No new environment variable.
- **Phone sign-out.** Logins use `platform: "web"` (one client reports that
  the cloud keeps one session per platform, so the phone is left alone), and
  the token is reused until the cloud refuses it: a login happens a few times
  a day at most, never at every sync. If it still signs the phone out, the
  fallback is a second Renpho account given access to the first; this design
  does not build that.
- **When.** At connection: the whole history. Then every 6 hours by the
  existing background beat, and on a "Synchroniser" button. Each later import
  reads pages newest first and stops at the first page whose measurements are
  all already known. On 429, no retry before `Retry-After` (15 minutes when
  absent). After a wrong-password answer, no further attempt until the member
  reconnects (never hammer a login).
- **Both stores are read.** A measurement present in both keeps the
  8-electrode copy. A member with a classic 4-electrode scale gets everything
  except the zones.
- **Failure.** `last_error` is shown in Settings in French, like Google
  Health. Nothing else in the app depends on the link being alive.
- **Disconnect.** Removes the credentials and the token. A second button
  removes the imported measurements too, including the `body_weights` rows
  whose source is `renpho`.

### Storage

```sql
CREATE TABLE IF NOT EXISTS renpho (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  login_cipher BLOB,          -- sealed {email, password}; NULL = access lost
  token_cipher BLOB,          -- sealed {token, renphoUserId, expAt}
  connected_at INTEGER NOT NULL,
  last_sync_at INTEGER, last_try_at INTEGER, retry_after INTEGER,
  last_error TEXT
);
CREATE TABLE IF NOT EXISTS body_measures (
  user_id INTEGER NOT NULL REFERENCES users(id),
  source TEXT NOT NULL,       -- 'renpho'
  source_id TEXT NOT NULL,    -- the measurement id at the source
  measured_at INTEGER NOT NULL,  -- ms
  local_date TEXT NOT NULL,   -- YYYY-MM-DD in the measurement's own time zone
  weight_kg REAL, fat_pct REAL, muscle_kg REAL, skeletal_muscle_kg REAL,
  water_pct REAL, bone_kg REAL, visceral REAL, bmr_kcal REAL, body_age REAL,
  la_muscle_kg REAL, ra_muscle_kg REAL, trunk_muscle_kg REAL,
  ll_muscle_kg REAL, rl_muscle_kg REAL,
  la_fat_kg REAL, ra_fat_kg REAL, trunk_fat_kg REAL, ll_fat_kg REAL, rl_fat_kg REAL,
  raw TEXT NOT NULL,          -- the decrypted measurement as received
  PRIMARY KEY (user_id, source, source_id)
);
```

- Every measurement is kept. `raw` is kept so that a field read wrongly, or
  not read at all today, can be fixed later without asking the cloud again.
- **The day's value is the first measurement of the day**: morning weigh-ins
  are the most comparable. (My call.)
- Each import also writes the day's weight into `body_weights` with source
  `renpho`, through `recordBodyWeight`: the real-load computation for pull-ups
  and dips keeps a single source.
- **Priority between sources of a day's weight** (a change to
  `recordBodyWeight`): typed by hand, then `renpho`, then any other import.
  A source never replaces a value of a higher one. Renpho commonly feeds
  Google Health too, and that import keeps the last weigh-in of the day:
  without this rule the day's weight would flip with whichever import ran
  last. (My call.)
- **The "Poids" metric is drawn from `body_weights`**, not from
  `body_measures`: the history from before the scale stays visible and the
  weight shown is the one used for the real load. The other metrics come from
  `body_measures`. (My call.)
- **`muscle` versus `sinew`.** The four clients disagree on which is a mass in
  kg and which is a percentage. The mapping is decided by magnitude at import
  (a value above the body weight times 0.9 or below 15 cannot be a muscle mass
  in kg for an adult) and checked against a real measurement before release
  (see Open points). Every value outside a plausible range is stored as NULL,
  never guessed.

### API

All of it member-only, like `/api/body-weights`.

- `GET /api/renpho` status: `{available, connected, lastSyncAt, lastError, measures}`. Never a credential.
- `POST /api/renpho/connect {email, password}`: logs in, seals, starts the first import.
- `POST /api/renpho/sync`, `DELETE /api/renpho` (`?data=1` also removes the measures).
- `GET /api/body?from=&to=&date=`: what the "Corps" block draws (below).

### What "trend" means (`server/src/body.ts`, pure functions)

- The trend of a metric on a day is the mean of the day values of the 7 days
  ending that day, when at least 3 of them have a value; otherwise there is no
  trend that day.
- The change over a period is the trend on its last day with one, minus the
  trend on its first day with one, and is given only when those two days are
  at least 14 days apart. Otherwise the client shows "pas encore assez de
  pesées" in place of the figure.
- Zones for the comparison with training:

  | Zone | Scale | Muscle groups of the catalogue |
  |---|---|---|
  | Bras | left arm + right arm | biceps, triceps, forearms, shoulders |
  | Tronc | trunk | chest, back, core |
  | Jambes | left leg + right leg | quadriceps, hamstrings, glutes, calves |

  `full-body` exercises count in the three zones. Exercises created by a
  member have no muscle group today (only free text): they are left out of
  the zone sets, and a line under the zones says how many sets were not
  counted when there are any. Giving them a group is not part of this work.
  Training is counted in **sets done per
  week**, not in kilograms lifted: volume in kg makes no sense across
  bodyweight and loaded exercises. (My calls.)

`GET /api/body` returns, for the period: per metric the day values, the trend
line and the change; per zone the weekly muscle trend and the weekly sets;
left / right values of the latest measurement.

### The "Corps" block (Stats tab, own stats only)

It replaces today's body-weight chart, which becomes its first metric. A
member with no body measure keeps exactly what they have today.

```
┌───────────────────────────────────┐
│ Corps                 3 mois ▾    │  ← the tab's existing period selector
│                                   │
│ Poids      Masse grasse           │
│ 66,2 kg    14,8 %                 │
│ +0,4       −0,6                   │
│ Muscle     Graisse viscérale      │
│ 53,1 kg    4                      │
│ +0,7       =                      │
│                                   │
│ [Poids] [Gras] [Muscle] [Eau]     │  ← chips, one chart
│   ·  · ·                          │
│ ─────────────╱‾‾‾──────           │  dots = weigh-ins, line = trend
│                                   │
│ Par zone                          │
│ Bras     6,3 kg   +0,2            │
│  ───────╱‾‾‾‾‾‾‾                  │  muscle trend
│  ▂ ▅ ▅ ▇ ▅ ▇ ▇ ▅ ▇ ▇ ▇ ▅          │  sets per week on that zone
│  G 3,1 · D 3,2                    │
│ Tronc   25,4 kg   +0,3   …        │
│ Jambes  17,9 kg   =      …        │
│                                   │
│ Dernière pesée : ce matin         │
└───────────────────────────────────┘
```

- The four key figures are the latest trend values, with the change over the
  period under each. No colour judgement on the weight (up is not "good" or
  "bad"); fat down and muscle up use the app's existing "better" mark.
- The left / right line appears only for the arms and legs, and only on a
  scale that gives them.
- Settings gets a "Balance Renpho" block next to "Google Health": e-mail,
  password, connect; then state, last import, error if any, synchronise,
  disconnect. One line says the link is unofficial and may stop working, and
  that the password is kept encrypted on the server.

### AI analysis

The context built in `ai/analysis.ts` gets, when the member has measures: the
trend and the change over the history window the analysis already sends (8
weeks, `HISTORY_WEEKS`), never over the single week under review, for weight, fat %, muscle, and
the three zones, with one rule line: these are impedance estimates, read the
direction over weeks, never a single value. No new suggestion kind.

### MCP

`get_body_composition { days? }` (default 90, max 365): latest measurement,
trends and changes, zones. Read-only, the token's own member only, like
`get_body_weight`.

### Public pages

`privacy.html` gets a paragraph on the Renpho link (what is stored, that the
password is kept encrypted, how to delete). The README feature list gets a
line.

## Testing

- `renpho.test.ts` with a fake cloud that encrypts and decrypts for real:
  login, dead token then one re-login, wrong password then silence, 429,
  paging that stops on known measurements, both stores merged, no credential
  in any JSON answer or log line.
- `body.test.ts`: trend, change, the "not enough" cases, day value, zones.
- `app.test.ts`: another member cannot read anything; `none` mode works.
- Client at 375 px then tablet, light and dark, with no measure, a few
  measures, a 4-electrode history, an 8-electrode history.

## Open points, settled before release, not before building

1. **A real account has never been read.** Before the screen is built, a
   probe script (`server/scripts/renpho-probe.ts`, credentials from the
   environment, prints field names with values of the latest measurement) is
   run by the owner or with credentials the owner provides to the server
   himself. It settles: whether an account created in Europe logs in with
   `areaCode: "US"`, the `muscle` / `sinew` meaning, the exact per-limb field
   names on the Nova, and whether the phone app stays signed in.
2. If the probe shows the phone is signed out at each login, stop and ask the
   owner before going further.

## Left to the builder

File split inside the client, component names, exact French wording, chart
details, the plausible ranges of each metric, page size, the shape of the
`GET /api/body` JSON.
