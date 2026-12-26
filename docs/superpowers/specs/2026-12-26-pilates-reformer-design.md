# Pilates on a reformer, and an exercise bike

Date: 2026-12-26. Status: waiting for approval.

## Intent

Some members train on a Pilates reformer and an exercise bike and want to
follow that work in Trainerr. Today the app only knows strength
training: every exercise is loaded in kilograms, every set is followed by a
rest, progress is "more weight, more reps". Such a member should be able to tick the two
machines, ask for a programme that is Pilates only, and follow a session on
the reformer with the same guidance (figure, target, next exercise) the
strength members have. The request was: add the two machines and all their
exercises, and a way to say "Pilates only" when a programme is created.

## Goals

1. **Two new pieces of equipment**: a Pilates reformer (with an optional box)
   and an exercise bike, in the member's equipment.
2. **The reformer repertoire** in the library: about forty exercises, each
   with its instructions and its animated figure on the machine.
3. **Resistance in springs**, not kilograms: 0 to 5 springs per exercise.
4. **A discipline** on every exercise (strength, Pilates, cardio) and a
   "Pilates" choice when a programme is created with the AI, and in the
   exercise picker.
5. **A session that flows**: an exercise can be followed by the next one with
   no rest screen.
6. **The bike, simply**: one timed exercise, shown as a duration.

## Non-goals (a second delivery, to be designed after this one is used)

- The bike in depth: resistance level, distance, cadence, intervals.
- The right activity type on Garmin Connect (Pilates, indoor cycling): for
  now a Pilates session is not sent to Garmin at all (see Design).
- Stats made for Pilates (time under practice, repertoire covered). The Stats
  tab keeps working as it is.
- Mat Pilates, the chair, the Cadillac, the tower.
- Reformers with springs of different strengths (colours): this design
  counts identical springs.
- Video or photos of the exercises.

## Anti-goals

- **Strength logic applied to Pilates.** No "add a spring" advice, no personal
  record on springs, no "last set to failure". On a reformer fewer springs is
  often harder: the app must never suggest that more is better.
- **Springs counted as kilograms** anywhere: volume, feed, weekly summary,
  AI analysis, Garmin.
- **Any change for the members who only do strength.** Their library, picker,
  programme form, run screen and stats look and behave exactly as today
  unless they tick a new machine.
- **An exercise without its figure.** Every catalogue entry keeps its own
  animated figure (existing rule, enforced by a test).

## Constraints

- Public repository, nothing personal. Interface in French, phone first
  (375 px) then tablet, Inkrr design system, figures in the existing SMIL
  model (13 joints, two poses, scene and parts).
- Catalogue entries are code (`server/src/catalog/entries/*.ts`), synced by
  slug at start-up; slugs never change. The client keeps its own copy of the
  lists of groups and equipment (`client/src/types.ts`).
- The catalogue tests stay: at least 150 entries, an `anim` on every entry,
  the figure list identical on client and server, the geometric checks on
  every figure.
- Schema in `db.ts`, data changes in `migrations.ts`. `AUTH_MODE=none` works.
- No new dependency.

## Approaches

1. **Pilates inside the strength mould**: reformer exercises as ordinary
   entries, springs stored in the kilogram field. Fast, wrong everywhere else
   (volume in "kg", records pushing for more springs, forced rest).
2. **A discipline on every exercise (chosen)**: strength, Pilates or cardio.
   The discipline decides what the app shows and what it must not do. Sessions,
   run screen, figures, feed, XP and the AI coach are reused.
3. **A separate Pilates section** with its own screens: clean on paper, but it
   doubles the app and cuts the member off from the feed, the stats and the coach.

The owner left the how to the builder; 2 is the builder's call.

## Design

### Model

- `CatalogEntry` gains `discipline: 'strength' | 'pilates' | 'cardio'`
  (the 150 existing entries are `strength`) and `load: 'kg' | 'springs' | 'none'`
  derived for existing entries from `weighted` (`kg` when weighted, else
  `none`). Columns `exercises.discipline` and `exercises.load_kind`, filled by
  the catalogue sync. A member's own exercise is `strength`, and its load
  follows its `weighted` flag, as today.
- Equipment gains `reformer`, `reformer-box` and `exercise-bike`. French
  labels: "Reformer Pilates", "Box de reformer", "Vélo d’appartement".
  The "gym = everything" profile includes **none** of the three: in gym mode
  a line "J’ai aussi" offers them as ticks. This is what keeps the app
  unchanged for strength-only members. (My call.)
- Stored profile: `{mode: 'gym', extras?: Equipment[]}` where `extras` only
  accepts the three new values; a stored gym profile without `extras` stays
  valid and means none. Gym access = every other piece of equipment, plus the
  extras. Home mode: the three are ordinary ticks in the checklist.
- `workout_items.springs INTEGER` (0 to 5, NULL when the exercise is not
  loaded in springs) and `session_sets.springs INTEGER`. The kilogram fields
  stay NULL for these exercises. `MAX_SPRINGS = 5`, one constant on each side.
  A catalogue entry loaded in springs carries `defaultSprings` (0 to 5).
- Starting value of the springs stepper in a session: the last set the member
  did of that exercise, else the item's planned `springs`, else the entry's
  `defaultSprings`. The "last time" line is kept and reads
  "8 reps · 3 ressorts".
- Rest: `rest_seconds` of a workout item may now be 0 (today 10 to 600),
  meaning "no rest screen, straight to the next step". The member's general
  rest setting keeps its 10 to 600 range.
- Rest 0 and supersets are two separate things. `superset` keeps its meaning
  and its code path (pairing, rest after the pair) untouched. Rest 0 only
  acts at the place where a rest screen would have been shown: it skips it.
  So on a superset pair, the rest that counts is still the one after the
  pair, and it may be 0. The Pilates coach expresses flow with rest 0 only,
  never with `superset`.
- No discipline is stored on a workout or a programme: it is a filter at
  creation time. The editor may mix disciplines freely. Substitutes offered
  for an exercise are of the same discipline. Any later AI creation
  (new programme, added workout) asks the discipline again in its form.
- Mode `time` with `load: 'springs'` is allowed (holds, the hundred): it is
  shown as today's timed exercises, "Tenue" in seconds. "Durée" in minutes is
  for `cardio` entries only.
- Muscle groups are unchanged: each Pilates entry is filed under the existing
  group it works most (core, glutes, quadriceps, back, shoulders…), so the
  group chips, the substitutes and the body zones keep working.

### The repertoire (builder may adjust names, not the families)

Each entry: French name, group, muscles, equipment (`reformer`, plus
`reformer-box` where the box is needed), mode, `load: 'springs'`,
`defaultSprings`, instructions of 60 characters or more, its
figure. About forty, in these families:

- **Footwork** (lying, feet on the bar): heels, toes, Pilates V, wide,
  single leg, calf raises.
- **Lying, straps on the feet**: frog, leg circles, leg lowers, short spine.
- **Lying, straps in the hands**: the hundred, coordination, arm pulls,
  arm circles.
- **Bridges** on the footbar: bridge, single-leg bridge.
- **Sitting or kneeling, straps in the hands**: rowing front, rowing back,
  chest expansion, biceps curl, triceps, hug a tree, side arm pull.
- **On the box**: pulling straps, T pull, swan, backstroke, short box round
  back, short box flat back, short box side reach, hamstring curl.
- **Planks and stretches on the carriage**: long stretch, down stretch,
  up stretch, elephant, knee stretches round, knee stretches arched.
- **Standing and kneeling legs**: scooter, side splits, lunge.
- **Sitting**: stomach massage round, stomach massage flat, mermaid, teaser.
- **Side lying**: side-lying leg press.

Cardio: one entry, "Vélo d’appartement", `exercise-bike`, mode `time`,
`load: 'none'`, group `quadriceps`.

### Figures

- A static scene `REFORMER` (frame, footbar, shoulder rests, risers) and the
  moving carriage as a part that follows the body (hip, feet or hands
  according to the exercise); straps as the existing cable part from the
  risers to the hands or feet; the box as a part on the carriage. A scene
  `BIKE` (frame, saddle, handlebar, flywheel), feet on the pedals; with two
  poses the pedalling is a back-and-forth, accepted.
- If the existing kinds of scene elements and parts cannot draw a carriage
  that slides (a rectangle moving with an anchor), one new part kind is added
  to `core.ts` and the renderer; nothing else in the model changes.
- One figure per entry, in new files `client/src/anim/sets/pilates.ts` and
  `cardio.ts`, registered like the others and listed in
  `server/src/catalog/anims.ts`.

### Where the discipline shows

- **Settings → equipment and the Exercises screen**: the three new ticks.
- **Exercise picker and Exercises screen**: a row of discipline chips
  ("Musculation", "Pilates", "Cardio") above the muscle-group chips, shown
  only when the member's equipment allows at least one exercise of a second
  discipline, which can only happen once a new machine is ticked. Without
  it, nothing changes on screen.
- **Créer avec l’IA**: a choice "Discipline" with "Musculation" and
  "Pilates reformer", the second shown only when the member has the reformer.
  With Pilates: only Pilates entries doable with the member's equipment are offered to
  the model; the coach is briefed as a Pilates reformer teacher (flowing
  order from warm-up footwork to stretches, one or two sets of 6 to 10 slow
  repetitions, springs per exercise between 0 and 5, rest 0 between most
  exercises, no failure, no progression by load); the goals offered become
  "Tonus et posture", "Mobilité", "Gainage" in place of the strength goals.
  The validation of the answer checks `springs` (integer 0 to 5, only on
  entries loaded in springs) and accepts rest 0.
- **Workout editor**: for an entry loaded in springs, a "Ressorts" stepper
  (0 to 5) in place of the weight and implement fields; rest may be set to
  "Enchaîner" (0).
- **Run screen**: "Ressorts" stepper in place of "Charge" (no plate line);
  after a step whose rest is 0 the next step opens directly. For the bike,
  the target is labelled "Durée" and shown in minutes; the summary and the
  history say "20 min", never "tenue".
- **History, feed, weekly summary, member pages**: a set loaded in springs
  reads "8 reps · 3 ressorts"; these sets add nothing to the volume in kg; a
  session with no kilogram at all shows its duration and its number of
  exercises where the volume would be.

### What Pilates switches off

- Progression advice (`adviceFor`) returns nothing for an entry that is not
  `strength`.
- Records: sets of entries that are not `strength` are never counted as
  records.
- The AI analysis and weekly review: Pilates and cardio sets are listed with
  springs or minutes, and one rule line says not to suggest progression by
  load on them; suggestion kind `weight` is refused on them.
- Garmin: a session is sent only if at least one of its sets belongs to a
  `strength` entry, and only those sets are sent. A pure Pilates or bike
  session is not sent (the upload is hard-wired to strength training; sending
  Pilates as strength would be wrong data on the member's watch account). Nothing is
  shown about the skip. For a mixed session the sets are filtered before the
  activity is built; duration and the rest come from the whole session, as
  today.
- XP is unchanged (50 per session, 10 per set).

## Testing

- Catalogue: every Pilates and cardio entry valid, with its figure; the
  figure tests pass on the new files; discipline and load synced.
- Equipment: gym without the reformer, gym plus the tick, home checklist.
- Programme: springs range, rest 0 accepted on an item, refused for the
  general setting; a Pilates form offers only Pilates entries; the strength
  form is byte-identical to today's for a member without the new machines.
- Run: a step with rest 0 goes straight on; springs saved on the set; bike
  duration saved in seconds, shown in minutes.
- No advice, no record, no kilogram volume, no Garmin upload for Pilates sets.
- Screens at 375 px then tablet, light and dark: equipment, picker with and
  without the discipline chips, AI form in both disciplines, editor and run
  screen on a springs exercise, run screen on the bike, a feed card and a
  history line of a Pilates session, three or four figures per family.

## Left to the builder

The exact list and French names within the families, the group of each entry,
the drawing of each figure, each entry's default springs, file split,
component names, the wording of the coach's brief.
