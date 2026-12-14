import type { DatabaseSync } from 'node:sqlite';
import { SEED_EXERCISES, SEED_WORKOUTS } from './seed.ts';
import { sessionRecords } from './records.ts';

/** Content of the first release, to recognise what the user has not edited. */
export const LEGACY_ROW_NAME = 'Rowing haltère à un bras';
export const LEGACY_PULLUP_NOTES =
  'Prise pronation, mains un peu plus larges que les épaules. Monte le menton au-dessus de la barre, redescends bras tendus sans te balancer.';
export const LEGACY_LEG_RAISE_NOTES =
  'Suspendu à la barre ou en appui sur la tour. Monte les jambes (fléchies ou tendues) sans balancier, redescends en contrôlant.';

/** Notes of the isolation exercises before the 2026-11-29 reinforcement (without the last set to failure). */
export const LEGACY_ISOLATION_NOTES: Record<string, string> = {
  'Oiseau buste penché': 'Buste penché vers l’avant, genoux légèrement fléchis. Écarte les haltères sur les côtés, coudes un peu pliés, sans monter les épaules.',
  'Élévations latérales': 'Debout, haltères légers. Monte les bras sur les côtés jusqu’à l’horizontale, coudes un peu fléchis, puis redescends lentement.',
  'Curl haltères debout':
    'Debout, un haltère dans chaque main, paumes vers l’avant, coudes collés au corps. Monte les haltères sans avancer les coudes ni balancer le buste (dos contre un mur si besoin), redescends lentement jusqu’à l’extension complète.',
};

interface DataMigration {
  id: string;
  run(db: DatabaseSync): void;
}

const seedExercise = (name: string) => {
  const e = SEED_EXERCISES.find((x) => x.name === name);
  if (!e) throw new Error(`exercice de semis inconnu : ${name}`);
  return e;
};

/** Creates the seed exercise if it is missing (by name) and returns its id. */
function ensureExercise(db: DatabaseSync, name: string): number {
  const e = seedExercise(name);
  const found = db.prepare('SELECT id FROM exercises WHERE name = ?').get(e.name) as { id: number } | undefined;
  return (
    found?.id ??
    Number(
      db
        .prepare('INSERT INTO exercises (name, muscles, mode, weighted, unilateral, notes, media, anim, builtin, created_at) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, 1, ?)')
        .run(e.name, e.muscles, e.mode, e.weighted ? 1 : 0, e.unilateral ? 1 : 0, e.notes, e.anim, Date.now()).lastInsertRowid,
    )
  );
}

/**
 * Adds a seed exercise right after another one in a named workout, shifting what follows.
 * Does nothing if the workout no longer has the anchor exercise (edited by hand) or already contains the new one.
 * Returns the id of the new exercise, created in the library in every case.
 */
function insertAfter(db: DatabaseSync, workout: string, anchor: string, item: { exercise: string; sets: number; targetMin: number | null; targetMax: number | null }): number {
  const newId = ensureExercise(db, item.exercise);
  const at = db
    .prepare(
      `SELECT i.workout_id AS wid, i.position FROM workout_items i
       JOIN workouts w ON w.id = i.workout_id JOIN exercises e ON e.id = i.exercise_id
       WHERE w.name = ? AND e.builtin = 1 AND e.name = ? ORDER BY i.position DESC LIMIT 1`,
    )
    .get(workout, anchor) as { wid: number; position: number } | undefined;
  if (!at) return newId;
  if (db.prepare('SELECT 1 FROM workout_items WHERE workout_id = ? AND exercise_id = ?').get(at.wid, newId)) return newId;
  db.prepare('UPDATE workout_items SET position = position + 1 WHERE workout_id = ? AND position > ?').run(at.wid, at.position);
  db.prepare('INSERT INTO workout_items (workout_id, exercise_id, position, sets, target_min, target_max, weight) VALUES (?, ?, ?, ?, ?, ?, NULL)').run(
    at.wid, newId, at.position + 1, item.sets, item.targetMin, item.targetMax,
  );
  return newId;
}

const DATA_MIGRATIONS: DataMigration[] = [
  {
    // The one-arm row is replaced in the workouts by the chest-supported row, a steadier
    // position (the old one stays in the library, the history still points to it).
    // Leg raises: 3×max allowed sloppy high-rep sets, now a strict 8-15 with the pelvis tucked.
    id: '2026-11-09-rowing-appuye-releves',
    run(db) {
      const next = seedExercise('Rowing buste appuyé sur banc incliné');
      const old = db.prepare('SELECT id FROM exercises WHERE builtin = 1 AND name = ?').get(LEGACY_ROW_NAME) as { id: number } | undefined;
      if (old) {
        const found = db.prepare('SELECT id FROM exercises WHERE name = ?').get(next.name) as { id: number } | undefined;
        const nextId =
          found?.id ??
          Number(
            db
              .prepare('INSERT INTO exercises (name, muscles, mode, weighted, unilateral, notes, media, anim, builtin, created_at) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, 1, ?)')
              .run(next.name, next.muscles, next.mode, next.weighted ? 1 : 0, next.unilateral ? 1 : 0, next.notes, next.anim, Date.now()).lastInsertRowid,
          );
        db.prepare('UPDATE workout_items SET exercise_id = ? WHERE exercise_id = ?').run(nextId, old.id);
      }

      const legs = seedExercise('Relevés de jambes');
      const row = db.prepare('SELECT id, notes FROM exercises WHERE builtin = 1 AND name = ?').get(legs.name) as { id: number; notes: string } | undefined;
      if (row) {
        if (row.notes === LEGACY_LEG_RAISE_NOTES) db.prepare('UPDATE exercises SET notes = ? WHERE id = ?').run(legs.notes, row.id);
        db.prepare('UPDATE workout_items SET target_min = 8, target_max = 15 WHERE exercise_id = ? AND target_min IS NULL AND target_max IS NULL').run(row.id);
      }
    },
  },
  {
    // Quick warm-up before the first set (max-effort pull-ups and dips on cold joints are
    // harsh). No stretching at the end of the workout: no proven benefit.
    // Only the original workouts that have no warm-up yet are touched.
    id: '2026-11-11-echauffement',
    run(db) {
      const up = db.prepare("UPDATE workouts SET warmup = ? WHERE name = ? AND warmup = ''");
      // frozen on the two workouts that existed then: a hand-made "Séance C" is not concerned
      for (const w of SEED_WORKOUTS.filter((x) => x.name === 'Séance A' || x.name === 'Séance B')) up.run(w.warmup, w.name);
    },
  },
  {
    // Workout A no longer needs the bench, so it can be done with the dip station alone.
    // Chest-supported row → inverted row under the dip bars (bodyweight, the weight that
    // was set no longer means anything), incline curl → standing curl (weight kept).
    // The old exercises stay in the library. Sets already recorded under the
    // chest-supported row are moved to the inverted row, without a weight: on a database
    // from that release they were inverted rows. The incline curl history does not move.
    id: '2026-11-12-seance-a-sans-banc',
    run(db) {
      const a = db.prepare("SELECT id FROM workouts WHERE name = 'Séance A'").get() as { id: number } | undefined;
      const ensure = (name: string) => ensureExercise(db, name);
      const swap = (from: string, to: string, keepWeight: boolean) => {
        const toId = ensure(to);
        const old = db.prepare('SELECT id FROM exercises WHERE builtin = 1 AND name = ?').get(from) as { id: number } | undefined;
        if (!a || !old) return;
        db.prepare(`UPDATE workout_items SET exercise_id = ?${keepWeight ? '' : ', weight = NULL'} WHERE workout_id = ? AND exercise_id = ?`).run(toId, a.id, old.id);
      };
      swap('Rowing buste appuyé sur banc incliné', 'Rowing inversé', false);
      const bench = db.prepare("SELECT id FROM exercises WHERE builtin = 1 AND name = 'Rowing buste appuyé sur banc incliné'").get() as { id: number } | undefined;
      if (bench) {
        db.prepare("UPDATE session_sets SET exercise_id = ?, exercise_name = 'Rowing inversé', weight = NULL WHERE exercise_id = ?").run(ensure('Rowing inversé'), bench.id);
      }
      swap('Curl incliné sur banc', 'Curl haltères debout', true);
    },
  },
  {
    // Two workouts a week with every pull-up set taken to failure leave no room to
    // recover. Pull-ups move to 3×3-5 with reps in reserve,
    // and chin-ups (to failure as well) give way to negatives, while the
    // pull-ups build back up. Chin-ups stay in the library. Only the items
    // still at their original setting (4×max, 3×max) are touched.
    id: '2026-11-16-tractions-recadrees',
    run(db) {
      const pull = seedExercise('Tractions');
      const row = db.prepare('SELECT id, notes FROM exercises WHERE builtin = 1 AND name = ?').get(pull.name) as { id: number; notes: string } | undefined;
      if (row) {
        if (row.notes === LEGACY_PULLUP_NOTES) db.prepare('UPDATE exercises SET notes = ? WHERE id = ?').run(pull.notes, row.id);
        db.prepare('UPDATE workout_items SET sets = 3, target_min = 3, target_max = 5 WHERE exercise_id = ? AND sets = 4 AND target_min IS NULL AND target_max IS NULL').run(row.id);
      }
      const negId = ensureExercise(db, 'Tractions négatives');
      const chin = db.prepare("SELECT id FROM exercises WHERE builtin = 1 AND name = 'Chin-ups'").get() as { id: number } | undefined;
      if (chin) {
        db.prepare('UPDATE workout_items SET exercise_id = ?, target_min = 3, target_max = 5 WHERE exercise_id = ? AND sets = 3 AND target_min IS NULL AND target_max IS NULL').run(negId, chin.id);
      }
    },
  },
  {
    // Leg raises plateau quickly and mostly work the hip flexors:
    // the ab wheel replaces them in the workouts, at 3×6-10. Leg raises stay in the library.
    id: '2026-11-26-roue-abdominale',
    run(db) {
      const wheelId = ensureExercise(db, 'Roue abdominale');
      const legs = db.prepare("SELECT id FROM exercises WHERE builtin = 1 AND name = 'Relevés de jambes'").get() as { id: number } | undefined;
      if (legs) {
        db.prepare('UPDATE workout_items SET exercise_id = ?, target_min = 6, target_max = 10 WHERE exercise_id = ? AND sets = 3 AND target_min = 8 AND target_max = 15').run(wheelId, legs.id);
      }
    },
  },
  {
    // The original workouts are short and leave room for more:
    // the plank is capped at 60 s, no direct triceps work, little biceps, no legs.
    // Workout A: inverted row at 4 sets, hammer curl after the curl.
    // Workout B: triceps extension and push-ups on handles (to failure) after the raises,
    //            plank → long-lever plank 3×30-45.
    // Workout C (legs) created and scheduled on Wednesday and Saturday if they are still rest days.
    // Isolation exercises: last set to failure, written in the notes if they were not edited.
    // Only the items still at their original setting change; nothing is removed from the library.
    id: '2026-11-29-programme-renforce',
    run(db) {
      const builtin = (name: string) => db.prepare('SELECT id FROM exercises WHERE builtin = 1 AND name = ?').get(name) as { id: number } | undefined;
      const seedItem = (workout: string, exercise: string) => {
        const it = SEED_WORKOUTS.find((w) => w.name === workout)?.items.find((i) => i.exercise === exercise);
        if (!it) throw new Error(`item de semis inconnu : ${workout} / ${exercise}`);
        return it;
      };

      const setNotes = db.prepare('UPDATE exercises SET notes = ? WHERE builtin = 1 AND name = ? AND notes = ?');
      for (const [name, legacy] of Object.entries(LEGACY_ISOLATION_NOTES)) setNotes.run(seedExercise(name).notes, name, legacy);

      const row = builtin('Rowing inversé');
      if (row) db.prepare('UPDATE workout_items SET sets = 4 WHERE exercise_id = ? AND sets = 3 AND target_min = 8 AND target_max = 12').run(row.id);
      insertAfter(db, 'Séance A', 'Curl haltères debout', seedItem('Séance A', 'Curl marteau'));

      insertAfter(db, 'Séance B', 'Élévations latérales', seedItem('Séance B', 'Extension triceps au-dessus de la tête'));
      insertAfter(db, 'Séance B', 'Extension triceps au-dessus de la tête', seedItem('Séance B', 'Pompes sur poignées'));
      const longPlank = ensureExercise(db, 'Gainage long levier');
      const plank = builtin('Gainage');
      if (plank) {
        db.prepare('UPDATE workout_items SET exercise_id = ?, target_min = 30, target_max = 45 WHERE exercise_id = ? AND sets = 3 AND target_min = 45 AND target_max = 60').run(longPlank, plank.id);
      }

      const legs = SEED_WORKOUTS.find((w) => w.name === 'Séance C')!;
      const legIds = legs.items.map((it) => ensureExercise(db, it.exercise));
      if (!db.prepare('SELECT 1 FROM workouts WHERE name = ?').get(legs.name)) {
        const pos = (db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS p FROM workouts').get() as { p: number }).p;
        const wid = Number(db.prepare('INSERT INTO workouts (name, subtitle, warmup, position, created_at) VALUES (?, ?, ?, ?, ?)').run(legs.name, legs.subtitle, legs.warmup, pos, Date.now()).lastInsertRowid);
        const ins = db.prepare('INSERT INTO workout_items (workout_id, exercise_id, position, sets, target_min, target_max, weight) VALUES (?, ?, ?, ?, ?, ?, NULL)');
        legs.items.forEach((it, i) => ins.run(wid, legIds[i], i, it.sets, it.targetMin, it.targetMax));
        const book = db.prepare('UPDATE schedule SET workout_id = ? WHERE weekday = ? AND workout_id IS NULL');
        for (const weekday of [2, 5]) book.run(wid, weekday); // Wednesday and Saturday, Monday = 0
      }
    },
  },
  {
    // Feed: each session shows its personal records, counted when it is saved. The sessions saved
    // before get theirs once, in the order they were finished (each against the ones finished before it).
    id: 'session-records',
    run(db) {
      const up = db.prepare('UPDATE sessions SET records = ? WHERE id = ?');
      for (const { id } of db.prepare('SELECT id FROM sessions ORDER BY finished_at, id').all() as { id: number }[]) up.run(sessionRecords(db, id), id);
    },
  },
];

const markerKey = (id: string) => `migrated:${id}`;

/**
 * Runs each data migration once on a database that is already seeded.
 * A freshly seeded database already holds the final state: everything is marked as done.
 */
export function runDataMigrations(db: DatabaseSync, opts: { fresh: boolean }): void {
  const done = db.prepare('SELECT 1 FROM settings WHERE key = ?');
  const mark = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)');
  for (const m of DATA_MIGRATIONS) {
    if (done.get(markerKey(m.id))) continue;
    db.exec('BEGIN');
    try {
      if (!opts.fresh) m.run(db);
      mark.run(markerKey(m.id), String(Date.now()));
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
}
