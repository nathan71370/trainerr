import { useEffect, useState } from 'react';
import { api, localDate } from '../api';
import { useStore } from '../store';
import { fmtDuration, fmtLongDate, fmtMinutes, fmtShortDate, plural } from '../format';
import { deltaTone, fmtBest, fmtDelta, fmtNum, fmtWeekRange, shiftDate, TENDANCE_LABEL, trendTag } from '../weekly';
import { Top } from '../components/ui';
import type { Delta, WeeklyExercise, WeeklySummary } from '../types';

/** Weekly review: what was done, compared with the week before. The computation comes from the server. */
export function Weekly() {
  const { go } = useStore();
  const ai = useStore((st) => st.boot?.ai ?? null);
  const today = localDate();
  const [date, setDate] = useState(today);
  const [data, setData] = useState<WeeklySummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let stale = false;
    setError(null);
    api
      .weekly(date)
      .then((d) => {
        if (!stale) setData(d);
      })
      .catch((e: unknown) => {
        if (!stale) setError(e instanceof Error ? e.message : 'erreur');
      });
    return () => {
      stale = true;
    };
  }, [date, attempt]);

  // the displayed week is kept while the next one loads
  const loading = !data || data.date !== date;
  const start = data?.week.start;
  const isCurrent = data ? today >= data.week.start && today <= data.week.end : true;
  const move = (days: number) => setDate(shiftDate(start ?? date, days));

  return (
    <>
      <Top title="Bilan de la semaine" sub={data ? `${isCurrent ? 'Cette semaine, ' : 'Semaine '}${fmtWeekRange(data.week.start, data.week.end)}` : 'Chargement…'}>
        <button className="btn btn-quiet btn-sm" onClick={() => go({ name: 'stats' })}>
          ‹ Stats
        </button>
        {ai !== null && (
          <button className="btn btn-quiet btn-sm" onClick={() => go({ name: 'aiAnalysis' })}>
            Analyse IA
          </button>
        )}
      </Top>

      <div className="week-nav">
        <button className="btn btn-quiet btn-sm" onClick={() => move(-7)} aria-label="Semaine précédente">
          ‹ Précédente
        </button>
        <button className="btn btn-quiet btn-sm" onClick={() => setDate(today)} disabled={isCurrent}>
          Cette semaine
        </button>
        <button className="btn btn-quiet btn-sm" onClick={() => move(7)} disabled={isCurrent} aria-label="Semaine suivante">
          Suivante ›
        </button>
      </div>

      {error ? (
        <div className="blank">
          <p>Impossible de charger le bilan : {error}</p>
          <button className="btn btn-quiet btn-sm" style={{ marginTop: 12 }} onClick={() => setAttempt((n) => n + 1)}>
            Réessayer
          </button>
        </div>
      ) : !data ? (
        <p className="muted">Chargement…</p>
      ) : (
        <div className="weekly" style={loading ? { opacity: 0.5 } : undefined} aria-busy={loading}>
          <Report data={data} current={isCurrent} />
        </div>
      )}
    </>
  );
}

function Report({ data, current }: { data: WeeklySummary; current: boolean }) {
  const { week, previous, delta } = data;
  const t = week.totals;
  const p = previous.totals;
  const nothing = week.sessionsDone === 0 && previous.sessionsDone === 0;

  if (nothing) return <div className="blank">Aucune séance cette semaine-là, ni la semaine d’avant.</div>;

  return (
    <>
      <div className="week-stats">
        <Stat
          label="Séances"
          value={String(week.sessionsDone)}
          sub={week.sessionsPlanned > 0 ? `sur ${week.sessionsPlanned} prévues` : undefined}
          delta={delta.sessionsDone}
          before={String(previous.sessionsDone)}
          abs
        />
        <Stat label="Volume" value={fmtNum(t.volumeKg)} unit="kg" delta={delta.volumeKg} before={`${fmtNum(p.volumeKg)} kg`} deltaUnit="kg" />
        <Stat label="Répétitions" value={String(t.reps)} delta={delta.reps} before={String(p.reps)} />
        <Stat label="Séries" value={String(t.sets)} delta={delta.sets} before={String(p.sets)} />
        {(t.seconds > 0 || p.seconds > 0) && <Stat label="Temps tenu" value={String(t.seconds)} unit="s" delta={delta.seconds} before={`${p.seconds} s`} deltaUnit="s" />}
        <Stat label="XP gagnée" value={String(week.xp)} delta={delta.xp} before={String(previous.xp)} xp />
      </div>
      <p className="muted week-note">
        Volume = charge × répétitions des séries avec haltères. {current ? 'La semaine n’est pas finie : les écarts comparent à la semaine d’avant entière.' : 'Chaque écart compare à la semaine d’avant.'}
      </p>

      {data.records.length > 0 && (
        <section className="week-section">
          <h2>{plural(data.records.length, 'record battu', 'records battus')}</h2>
          <ul className="week-records">
            {data.records.map((r) => {
              const discipline = data.exercises.find((e) => e.exerciseId === r.exerciseId && e.name === r.name)?.discipline;
              return (
                <li key={`${r.exerciseId ?? r.name}`}>
                  <b>{r.name}</b>
                  <span className="num">
                    {fmtBest(r.best, discipline)} <span className="muted">· avant : {fmtBest(r.previousBest, discipline)}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="week-section">
        <h2>Séances faites</h2>
        {week.sessions.length === 0 ? (
          <div className="blank">Aucune séance cette semaine-là.</div>
        ) : (
          <ul className="sessions">
            {week.sessions.map((s) => {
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
                      {fmtLongDate(s.date)} · {plural(s.setsDone, 'série')} · {fmtDuration(s.durationSeconds)}
                    </span>
                  </span>
                  <span className="xp num">+{s.xp}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="week-section">
        <h2>Exercices</h2>
        <ul className="week-exercises">
          {data.exercises.map((e) => (
            <ExerciseRow key={`${e.exerciseId ?? e.name}`} e={e} />
          ))}
        </ul>
        <p className="muted week-note">La tendance compare la meilleure série de chaque semaine : la charge d’abord, puis les répétitions.</p>
      </section>
    </>
  );
}

function Stat({ label, value, unit, sub, delta, before, deltaUnit, abs, xp }: { label: string; value: string; unit?: string; sub?: string; delta: Delta; before: string; deltaUnit?: string; abs?: boolean; xp?: boolean }) {
  // small numbers (sessions) read better as a raw difference than as a percentage
  const text = abs ? fmtDelta({ abs: delta.abs, pct: null }) : fmtDelta(delta, deltaUnit);
  return (
    <div className="week-stat">
      <span className="lbl">{label}</span>
      <span className={`val num${xp ? ' xp' : ''}`}>
        {value}
        {unit && <small>{unit}</small>}
      </span>
      {sub && <span className="muted sub">{sub}</span>}
      <span className="cmp num">
        <span className={`delta ${deltaTone(delta)}`}>{text}</span>
        <span className="muted">avant : {before}</span>
      </span>
    </div>
  );
}

function ExerciseRow({ e }: { e: WeeklyExercise }) {
  const w = e.week;
  const p = e.previous;
  const total = (x: NonNullable<WeeklyExercise['week']>) =>
    e.discipline === 'cardio' ? fmtMinutes(x.seconds) : e.kind === 'temps' ? `${x.seconds} s tenues` : e.kind === 'charge' ? `${plural(x.reps, 'rep')} · ${fmtNum(x.volumeKg)} kg de volume` : plural(x.reps, 'rep');
  const tag = trendTag(e);
  return (
    <li className={e.tendance}>
      <div className="head">
        <b>{e.name}</b>
        {tag && <span className={`tag ${tag}`}>{TENDANCE_LABEL[tag]}</span>}
      </div>
      {w ? (
        <p className="num">
          Meilleure série <b>{fmtBest(w.best, e.discipline)}</b>
          {p && <span className="muted"> · avant : {fmtBest(p.best, e.discipline)}</span>}
        </p>
      ) : (
        <p className="num muted">La semaine d’avant : {fmtBest(p?.best ?? null, e.discipline)}</p>
      )}
      <p className="num muted">
        {w ? `${plural(w.sets, 'série')} · ${total(w)}` : p ? `${plural(p.sets, 'série')} · ${total(p)}` : ''}
      </p>
    </li>
  );
}
