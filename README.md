<div align="center">

<img src="client/public/icons/icon-192.png" width="96" alt="" />

# Trainerr

**Strength training at home, on a tablet across the room.**

A self-hosted web app that runs your home workouts set by set, for people who train with a dip station, dumbbells and a bench and want big numbers, one button and a rest timer.

[![Docker image](https://github.com/nathan71370/trainerr/actions/workflows/docker.yml/badge.svg)](https://github.com/nathan71370/trainerr/actions/workflows/docker.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-black)](LICENSE)

<a href="https://buymeacoffee.com/AzRoDoRzA"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="40"></a>

</div>

![The home screen: today's workout ready to start, the week at a glance and the latest sessions](docs/screenshots/home.png)

## What it does

- **Today's workout**: the workout scheduled for the day, ready to start, with the week at a glance and the latest sessions. Any other workout can be started instead.
- **Guided run**: one set at a time, with a giant rep target readable from across the room (or a timer for holds), the reps and weight of last time, and a single button. It starts the rest timer, with beeps at 3-2-1 and a vibration, then moves on to the next set.
- **Supersets**: link two exercises that follow each other in a workout; the run alternates them with no rest in between and only starts the timer after the pair.
- **XP and levels**: every session earns 50 XP plus 10 per set. During a workout, one yellow mark per set done and a counter show what has been earned so far.
- **Stats**: sessions, volume lifted, reps, sets, time trained and XP over a period of your choice (4 weeks, 3 months, 6 months, 1 year, everything), each compared with the period before, with charts per week or month and the progression of every exercise.
- **Your equipment**: say once that you train at a gym, or tick what you have at home; lists and the exercise picker then show what you can actually do, with search and muscle-group filters. One switch shows the rest.
- **Pilates on a reformer and an exercise bike**: tick a reformer and 45 Pilates exercises appear, loaded in springs rather than kilograms, run as flowing sessions that chain one exercise into the next, and the AI coach can build a programme that is Pilates only. Tick an exercise bike and a ride is timed in minutes. Without either, nothing changes.
- **Weekly review**: what was done from Monday to Sunday against the week before, with the trend of each exercise and the records beaten. A plain computation, no AI.
- **AI coach** (optional, each member's own key): builds a programme, analyses the last 8 weeks, and can send a weekly check-in by itself (after the last session of the week or on a fixed day) with changes to accept or refuse one by one. Nothing changes without a tap.
- **Your own program**: workouts, sets, rep ranges, weights, warm-ups and the weekly schedule are all editable. A built-in catalogue of 196 exercises, read-only, sorted by muscle group and tagged with the equipment each one needs, each with its animated SVG figure; your own exercises can show a figure, an uploaded photo or gif, or a gif from a URL.
- **Alone or with friends**: without any setup the app serves one person. Behind an OpenID Connect provider, everyone signs in and gets their own program, history, XP, Garmin link and MCP tokens, and a newcomer can start by copying a member's program.
- **Notifications**: when a member finishes a session, the others get a push notification on the devices where they turned them on, and a like notifies the session's owner. Each member chooses whose sessions notify them and whether likes do. Needs sign-in (`AUTH_MODE=oidc`) and HTTPS; sessions saved more than 12 hours after they ended stay silent.
- **Body weight**: note it yourself or let it arrive from Google Health; it stays private, draws a curve in the Stats and gives the real load on pull-ups and dips.
- **Body composition**: link a Renpho scale and the fat, muscle, water and per-zone measurements arrive by themselves; only smoothed trends are shown, a "Body" block in the Stats sets them against training, and they stay private.
- **Garmin Connect**: every finished session becomes an activity in Garmin Connect (strength with its sets, Pilates, indoor cycling), and the whole history can be sent in one click, without duplicates.
- **MCP server**: a read-only [Model Context Protocol](https://modelcontextprotocol.io) endpoint lets an assistant read your program, sessions and weekly review.
- **Installable**: a PWA with light and dark themes, made for a phone in the hand or a tablet across the room.

The interface is in French for now. On first start the app seeds a three-workout program (pull, push, legs) that you can edit or replace.

| Workout in progress | Stats |
| --- | --- |
| ![A set in progress: the rep target in giant digits, yellow marks for the sets done and the XP earned so far](docs/screenshots/run.png) | ![The Stats tab over four weeks, with each figure compared with the period before](docs/screenshots/stats.png) |

| Dark theme | Phone |
| --- | --- |
| ![The charts of the Stats tab in the dark theme](docs/screenshots/stats-dark.png) | <img src="docs/screenshots/phone.png" width="320" alt="Today's workout on a phone" /> |

## Install

All you need is Docker. The image is prebuilt for `linux/amd64` and `linux/arm64`.

```bash
docker run -d --name trainerr -p 3000:3000 -v trainerr-data:/data ghcr.io/nathan71370/trainerr:latest
```

Then open http://localhost:3000. With Docker Compose, grab [`compose.yaml`](compose.yaml) and run:

```bash
docker compose up -d
```

Behind Traefik, [`compose.traefik.yaml`](compose.traefik.yaml) does the same without publishing a port:

```bash
TRAINERR_HOST=trainerr.example.com docker compose -f compose.traefik.yaml up -d
```

To build the image from source instead of pulling it, add [`compose.build.yaml`](compose.build.yaml).

> [!WARNING]
> **Out of the box, Trainerr has no authentication.** Anyone who can reach it can read and change everything, and link a Garmin account. Keep it on a private network (home LAN, VPN), or turn on sign-in as described below. Never expose it on the Internet without sign-in. Writes are also protected against cross-site requests (`Sec-Fetch-Site` / `Origin` check).

### Sign-in and several members

Add [`compose.oidc.yaml`](compose.oidc.yaml) to put Trainerr behind any OpenID Connect provider (authorization code + PKCE), with the [`oidc-app-auth`](https://github.com/nathan71370/oidc-app-auth) package:

```sh
docker compose -f compose.yaml -f compose.oidc.yaml up -d
```

Register `<APP_URL>/auth/callback` as the redirect URI at the provider. Who may sign in is decided by the provider; everyone who does becomes a member with their own data. Members can see each other's sessions and programs, never each other's settings, Garmin link or tokens.

On an install that already has data, **the first account of the `admin` group to sign in receives it** (program, history, XP, Garmin link); every other account starts empty. So sign in as the owner first, and make sure the provider sends the `groups` claim. Back up `/data` before switching: the database is migrated in place at start-up.

Everything to back up is in the `/data` volume: the SQLite database `trainerr.db`, the uploaded photos in `media/` and the Garmin token in `garmin/`. Installing the app and the offline page need **https**.

| Variable | Purpose | Default |
| --- | --- | --- |
| `PORT` | port the server listens on, inside the container | `3000` |
| `DATA_DIR` | folder of the database, the photos and the Garmin token | `/data` in the image |
| `MCP_TOKEN` | Bearer token of the MCP server for the first member; members can also create their own in Settings | unset |
| `FEED_TOKEN` | Bearer token of `GET /api/v1/feed`: the activity feed (who finished which workout, when, how long) for another app, read only; needs sign-in | unset |
| `AUTH_MODE` | `none`, or `oidc` for sign-in (set by `compose.oidc.yaml`) | `none` |
| `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` | the OpenID Connect provider and this app's client | required with `oidc` |
| `APP_URL` | public origin of Trainerr, e.g. `https://trainerr.example.com` | required with `oidc` and for Google Health |
| `HOME_URL` | address of a start page listing your apps, e.g. `https://start.example.com`: a home button in the header leads there; no button without it | unset |
| `VAPID_SUBJECT` | contact given to the push services with notifications, an `https:` URL or a `mailto:` address; the VAPID keys are created in the database on first start | `APP_URL` |
| `PUSH_HOSTS` | extra push-service hosts allowed as notification endpoints, comma-separated suffixes (the push services of Chrome, Firefox, Safari and Edge are always allowed) | unset |
| `SECRET_KEY` | secret (16 characters or more) that seals the AI keys members paste in Settings, their Google Health link and their Renpho link; without it the AI coach, Google Health and the Renpho link are off. Keep it: changing it makes stored keys unreadable | unset |
| `AI_ALLOWED_HOSTS` | hosts on a private network that members may use as their AI service, comma-separated (`host` or `host:port`); public hosts need nothing | unset |
| `GOOGLE_HEALTH_CLIENT_ID`, `GOOGLE_HEALTH_CLIENT_SECRET` | OAuth client used to read the members' body weight from Google Health (see [Google Health](#google-health)); needs `SECRET_KEY` and `APP_URL` | unset |
| `OIDC_SCOPES` | scopes asked at sign-in; `groups` is what tells an admin | `openid profile email groups` |
| `TRAINERR_TZ` | time zone used for the local start time of Garmin activities and for the nightly Renpho read (03:00 to 05:00) | `Europe/Paris` |
| `TRAINERR_PORT` | port published by `compose.yaml` | `3000` |
| `TRAINERR_HOST` | hostname routed by `compose.traefik.yaml` | required there |
| `TRAEFIK_NETWORK` | Traefik's external Docker network, in `compose.traefik.yaml` | `traefik` |
| `TRAEFIK_ENTRYPOINT` | HTTPS entrypoint, in `compose.traefik.yaml` | `websecure` |

Outside the image, three more variables locate the pieces: `STATIC_DIR` (the built client, `client/dist`), `GARMIN_PYTHON` (the Python interpreter of the Garmin bridge, `server/garmin/.venv/bin/python`) and `GARMIN_DIR` (the folder of `bridge.py`). `GARMIN_PAUSE` is the pause in seconds before each call to Garmin (default `1`).

The day shown as "today" is the one of the device; the server itself runs in UTC.

## AI coach

Each member can paste the key of their own AI service (Anthropic, or any OpenAI-compatible service) in Settings. The feature only exists when `SECRET_KEY` is set. Keys are sealed with AES-256-GCM, with a key derived from `SECRET_KEY` and the account id bound to each value: a copy of the database alone does not give them away, and a row moved to another account does not open. A key is never returned (only its last four characters), never logged, and is opened for one request at a time. Calls to the service go through a guarded fetch: https only, public addresses only unless the host is listed in `AI_ALLOWED_HOSTS`, bounded time and size, redirects never followed with the key. Changing the service or its address always asks for the key to be pasted again, so a stored key cannot be redirected; Anthropic has no address setting.

## MCP server

`/mcp` is a [Model Context Protocol](https://modelcontextprotocol.io) server (Streamable HTTP, stateless, JSON replies), **read-only**: no tool writes to the database. It is protected by a Bearer token, and a token reads the data of one member only. With no token at all `/mcp` answers 503, with a wrong one 401.

1. Create a token in **Réglages → MCP**. It is shown once and stored hashed; it can be deleted there at any time.
2. Declare the server in your client with the URL `https://trainerr.example.com/mcp` and the header `Authorization: Bearer <token>`.

A token can also come from the environment: `MCP_TOKEN=…` (for example `openssl rand -hex 32`) reads the first member, the one who owns the data of a single-user install.

| Tool | Parameters | Purpose |
| --- | --- | --- |
| `get_weekly_summary` | `date?` (YYYY-MM-DD, default: today in Paris) | review of the week and differences with the one before |
| `get_recent_sessions` | `limit?` (default 5, max 50) | latest sessions with their sets |
| `get_program` | none | schedule, workouts, the exercises you use or created, rest time |
| `get_exercise_history` | `exerciseId?` or `exerciseName?`, `limit?` (default 10, max 100) | sets of an exercise, session by session |

## Garmin Connect

Every finished session becomes an activity in Garmin Connect: a strength activity with its strength sets (exercise, reps, weight), a Pilates activity for a Pilates session, an indoor cycling activity for the bike alone; the last two carry their time and duration, no sets. The account is linked from the settings, where the whole history can also be sent in one click.

- **Unofficial API**: the bridge `server/garmin/bridge.py` uses [python-garminconnect](https://github.com/cyberjunky/python-garminconnect), which is not an official Garmin API and can break whenever Garmin changes its login. Saving a session never depends on Garmin.
- **Token**: the password only passes through to log in; only the token returned by Garmin is written, in `DATA_DIR/garmin/`. Treat that folder like a password.
- **No duplicates**: a session keeps the id of its activity as soon as it is created; only sessions without a link are sent, a single upload runs at a time, and before creating an activity the bridge looks for a strength activity already there at the same time.
- **Stops at the first refusal**: if Garmin refuses a session, the upload stops there and resumes at the next click, without recreating what exists.
- **Exercise mapping**: catalogue entries carry their own Garmin label (`server/src/catalog/entries`); your own exercises are mapped by animated figure (`server/src/garmin.ts`). An exercise without an equivalent goes to the generic category.

The image ships the bridge and its Python environment. In development the bridge needs its own:

```bash
cd server/garmin && uv venv --python 3.13 .venv && uv pip install --python .venv/bin/python -r requirements.txt
```

## Google Health

Members can connect their Google account in Settings so that their body weight arrives by itself, read through the [Google Health API](https://developers.google.com/health). Trainerr asks for one read-only scope and reads nothing but the weighings. The feature only exists when `GOOGLE_HEALTH_CLIENT_ID`, `GOOGLE_HEALTH_CLIENT_SECRET`, `SECRET_KEY` and `APP_URL` are set.

In the [Google Cloud console](https://console.cloud.google.com):

1. Create a project and enable the **Google Health API**.
2. Configure the OAuth consent screen: user type **External**, then publish it (**In production**). It can stay unverified and without a logo, Google then shows a warning screen on connection. Left in **Testing**, the link breaks after 7 days because refresh tokens expire.
3. Add the scope `https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly`.
4. Create an OAuth client of type **Web application** with the redirect URI `<APP_URL>/api/google-health/callback`, and give its id and secret to Trainerr.

- **Import**: the last 365 days on connection, then about every 6 hours and on demand. One value per day, the latest weighing of that day in the member's time zone.
- **Typed values win**: a weight a member notes or corrects by hand is never replaced by an import.
- **Token**: only the refresh token is kept, sealed like the AI keys (`SECRET_KEY`, bound to the account). It is never returned or logged. Disconnecting revokes it at Google and forgets it; the imported weights stay.
- **Private**: like the body weight itself, nothing of this is visible to other members.
- **Access lost**: when Google no longer accepts the token (access removed in the Google account, consent screen left in Testing), the link is dropped and Settings says to connect again.

## Development

Node 26 and npm workspaces. One container in production: a **Hono** server on `node:sqlite` serves the API under `/api`, the media under `/media` and the **Vite + React 19** build (Zustand, [Inkrr](https://github.com/nathan71370/inkrr) design system).

```bash
npm install
npm run dev        # client on :5175, API on :3002 (proxy for /api and /media)
npm test           # server (node --test, plus the Python bridge tests) and client (vitest)
npm run typecheck
npm run build && npm start
```

```
client/   Vite + React (src/runner.ts = workout engine, src/anim/* = SVG figures, src/screens/*)
server/   Hono + SQLite (src/app.ts routes, src/db.ts schema, src/seed.ts first content,
          src/migrations.ts data migrations, src/stats.ts and src/weekly.ts figures, src/mcp.ts,
          garmin/bridge.py Garmin Connect bridge)
```

In development `window.__store.getState()` exposes the client state. Contributions are welcome, an English interface included.

## API

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/health` | liveness check |
| GET | `/api/bootstrap?date=YYYY-MM-DD` | the whole state (settings, exercises, workouts, schedule, today, profile, recent sessions, last performances) |
| POST / PUT / DELETE | `/api/exercises[/:id]` | your own exercises (`anim`: slug of the figure catalogue, `mediaUrl`: gif from a URL); built-in ones answer 403 |
| POST / DELETE | `/api/exercises/:id/media` | uploaded photo or gif of one of your exercises (PNG, JPEG, GIF, WebP, 8 MB max) |
| PUT | `/api/me` | `{ name }`, the name the other members see |
| GET | `/api/members`, `/api/members/:id/program` | the members with their week (sessions, XP, records beaten: the weekly ranking, back to zero every Monday), and the program of one of them (read-only) |
| POST | `/api/members/:id/program/copy` | copies that member's workouts and schedule into yours, without the weights |
| GET / POST / DELETE | `/api/mcp-tokens[/:id]` | your MCP tokens |
| POST / PUT / DELETE | `/api/workouts[/:id]` | workouts (`items` replaces the list) |
| PUT | `/api/schedule` | `{ days: [id\|null × 7] }`, Monday first |
| PUT | `/api/settings` | `{ restSeconds }` (10 to 600) |
| POST | `/api/sessions` | finished session (`sets[]`), returns the XP and the profile |
| GET / DELETE | `/api/sessions/:id` | detail / deletion |
| GET | `/api/stats?from=&to=&date=` | stats over a period (YYYY-MM-DD, both days included) compared with the period before; without `from`, everything since the first session; `date` is today on the device |
| GET | `/api/stats/weekly?date=YYYY-MM-DD` | review of the week that contains the date (Monday to Sunday) and differences with the one before |
| GET / PUT / DELETE | `/api/body-weights[/:date]` | your body weight, one value per day (`{ kg }`, 20 to 400); `from` and `to` bound the list |
| GET / DELETE | `/api/google-health` | state of the Google Health link / disconnection (the imported weights stay) |
| GET | `/api/google-health/connect`, `/api/google-health/callback` | to Google's consent screen, and back from it |
| POST | `/api/google-health/sync` | imports the body weight now |
| GET / DELETE | `/api/garmin` | state of the Garmin Connect upload / logout |
| POST | `/api/garmin/login`, `/api/garmin/mfa` | Garmin login, then the two-factor code |
| POST | `/api/garmin/sync` | sends the sessions that are not in Garmin yet |
| POST | `/mcp` | read-only MCP server (Bearer token) |

## Support

Trainerr is free and stays that way. If it is useful to you, you can buy me a coffee.

<a href="https://buymeacoffee.com/AzRoDoRzA"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="48"></a>

## License

[MIT](LICENSE), nathan71370 and Trainerr contributors.
