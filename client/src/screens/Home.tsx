import { useStore } from '../store';
import { estimateMinutes, fmtDuration, fmtLongDate, fmtShortDate, fmtSpec, fmtSprings, fmtWeight, itemSprings, plural } from '../format';
import { WEEKDAYS_SHORT } from '../types';
import { otherWorkouts } from '../home';
import { places, ssClass } from '../superset';
import { LevelBadge, Top } from '../components/ui';
import { Welcome } from './Welcome';
import { ReviewCard } from '../components/ReviewCard';

export function Home() {
  const boot = useStore((s) => s.boot)!;
  const { go, startWorkout } = useStore();
  const { today, workouts, exercises, schedule, recentSessions, settings } = boot;
  // nothing to train with yet: the first screen
  if (workouts.length === 0) return <Welcome />;
  const workout = workouts.find((w) => w.id === today.workoutId);
  const done = today.sessionId !== null;
  const doneSession = recentSessions.find((s) => s.id === today.sessionId);
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const others = otherWorkouts(workouts, today.workoutId);
  const pairing = places(workout?.items ?? []);
  const totalSets = workout?.items.reduce((n, it) => n + (byId.has(it.exerciseId) ? it.sets : 0), 0) ?? 0;

  // the days already done this week (Monday → Sunday containing today)
  const weekDates = weekOf(today.date);
  const doneDates = new Set(recentSessions.map((s) => s.date));

  return (
    <>
    <Top eyebrow title={fmtLongDate(today.date)} />
    <LevelBadge profile={boot.profile} className="narrow-only" />
    <ReviewCard />
    <div className="home">
      <section>
        {workout ? (
          <>
            <h1 className="today-title">{workout.name}</h1>
            {workout.subtitle && <p className="today-sub">{workout.subtitle}</p>}
            <p className="today-meta num">
              {plural(workout.items.length, 'exercice')}, {plural(totalSets, 'série')}, environ {estimateMinutes(workout.items, exercises, settings.restSeconds)} min
            </p>
            <ul className="exlist">
              {workout.items.map((it, i) => {
                const ex = byId.get(it.exerciseId);
                if (!ex) return null;
                return (
                  <li key={it.id} className={ssClass(pairing[i])}>
                    <span className="name">
                      {pairing[i] === 'first' && <span className="ss-label">Superset</span>}
                      {ex.name}
                      {ex.unilateral && <span className="muted"> · par côté</span>}
                    </span>
                    <span className="spec num">
                      <b>{fmtSpec(it, ex.mode, ex.discipline === 'cardio')}</b>
                      {it.weight !== null && <> · {fmtWeight(it.weight)}</>}
                      {ex.load === 'springs' && <> · {fmtSprings(itemSprings(it, ex)!)}</>}
                    </span>
                  </li>
                );
              })}
            </ul>
            {done ? (
              <div className="start done" role="status">
                Séance terminée
                {doneSession && <span className="start-sub">+{doneSession.xp} XP · {fmtDuration(doneSession.durationSeconds)}</span>}
              </div>
            ) : (
              <button className="start" onClick={() => startWorkout(workout.id)}>
                Démarrer la séance
              </button>
            )}
            {!done && others.length > 0 && (
              <div className="other-workouts">
                <span className="muted">Plutôt une autre séance ?</span>
                {others.map((w) => (
                  <button key={w.id} className="btn btn-quiet" onClick={() => startWorkout(w.id)}>
                    {w.name}
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="rest-day">
            <h1 className="today-title">Repos</h1>
            <p className="today-sub">Rien de programmé aujourd’hui. Envie quand même ?</p>
            <div className="row" style={{ marginTop: 20 }}>
              {others.map((w) => (
                <button key={w.id} className="btn btn-quiet" onClick={() => startWorkout(w.id)}>
                  {w.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* once today's session is done: beside the list on a wide screen (no scrolling for it), under it on a phone */}
      {workout && done && (
        <div className="after-done">
          <button className="link redo" onClick={() => startWorkout(workout.id)}>
            Refaire la séance quand même
          </button>
          {others.length > 0 && (
            <div className="other-workouts">
              <span className="muted">Ou enchaîner avec</span>
              {others.map((w) => (
                <button key={w.id} className="btn btn-quiet" onClick={() => startWorkout(w.id)}>
                  {w.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <aside className="side">
        <section>
          <h2>Cette semaine</h2>
          <div className="week">
            {weekDates.map((date, i) => {
              const wid = schedule[i];
              const w = workouts.find((x) => x.id === wid);
              const isToday = date === today.date;
              return (
                <button key={date} className={`day${isToday ? ' today' : ''}`} onClick={() => go({ name: 'settings', page: 'schedule' })} aria-label={`${WEEKDAYS_SHORT[i]} : ${w ? w.name : 'repos'}`}>
                  <span className="d">{WEEKDAYS_SHORT[i]}</span>
                  <span className={`w${w ? '' : ' off'}`}>{w ? initials(w.name) : 'repos'}</span>
                  <span className={`dot${doneDates.has(date) ? ' on' : ''}`} />
                </button>
              );
            })}
          </div>
        </section>
        <section>
          <h2>Dernières séances</h2>
          {recentSessions.length === 0 ? (
            <div className="blank">Ta première séance terminée apparaîtra ici, avec son XP.</div>
          ) : (
            <ul className="sessions">
              {recentSessions.slice(0, 3).map((s) => {
                const d = fmtShortDate(s.date);
                return (
                  <li key={s.id}>
                    <span className="when num">
                      <b>{d.day}</b>
                      {d.month}
                    </span>
                    <span>
                      {s.workoutName}
                      <br />
                      <span className="muted num small">
                        {plural(s.setsDone, 'série')} · {fmtDuration(s.durationSeconds)}
                      </span>
                    </span>
                    <span className="xp num">+{s.xp}</span>
                  </li>
                );
              })}
            </ul>
          )}
          {recentSessions.length > 3 && (
            <button className="link" style={{ marginTop: 12 }} onClick={() => go({ name: 'history' })}>
              Tout l’historique
            </button>
          )}
        </section>
      </aside>
    </div>
    </>
  );
}

/** « Séance A » → « A », « Jambes » → « Ja » */
function initials(name: string): string {
  const m = /séance\s+(\S+)/i.exec(name);
  if (m) return m[1].slice(0, 2);
  return name.slice(0, 2);
}

/** The 7 dates (Monday → Sunday) of the week that contains `date`. */
function weekOf(date: string): string[] {
  const [y, m, d] = date.split('-').map(Number);
  const base = new Date(y, m - 1, d, 12);
  const monday = new Date(base);
  monday.setDate(base.getDate() - ((base.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const x = new Date(monday);
    x.setDate(monday.getDate() + i);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`;
  });
}
