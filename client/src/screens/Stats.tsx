import { useEffect, useRef, useState } from 'react';
import { Select } from '@azrodorza/inkrr/react';
import { api, localDate } from '../api';
import { useStore } from '../store';
import { plural } from '../format';
import { deltaTone, fmtBest, fmtDelta, fmtNum, fmtWeekRange } from '../weekly';
import { betterSet, bucketLabel, bucketTitle, dayNumber, exerciseKey, fmtDay, fmtHours, fmtInt, fmtRealLoad, loadPeriod, metricsFor, PERIODS, periodRange, savePeriod, type Period } from '../stats';
import { BarChart, ChartCard, LineChart, SplitBars, type Datum } from '../components/charts';
import { Top } from '../components/ui';
import { BodyBlock } from '../components/BodyBlock';
import { hasComposition } from '../body';
import { bodyKgText } from '../bodyWeight';
import type { BodySummary, BodyWeight, Delta, StatsExercise, StatsSummary } from '../types';

/** Exercises listed before « Voir les N exercices ». */
const SHORT_LIST = 8;
/** A range of days, with its year when it is not this year's (« du 20 janvier au 31 décembre 2025 »). */
const fmtRange = (from: string, to: string, today: string) => {
  const text = fmtWeekRange(from, to);
  return from.slice(0, 4) === to.slice(0, 4) && to.slice(0, 4) !== today.slice(0, 4) ? `${text} ${to.slice(0, 4)}` : text;
};

/**
 * Stats over a chosen period: every figure and chart below is recomputed by the server for that period.
 * `memberId`: another member's stats, inside their page (which has its own title): no title of its own here.
 */
export function Stats({ memberId }: { memberId?: number } = {}) {
  const { go } = useStore();
  const ai = useStore((st) => st.boot?.ai ?? null);
  const today = localDate();
  const [period, setPeriod] = useState<Period>(loadPeriod);
  const [data, setData] = useState<{ period: Period; stats: StatsSummary } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  // one's own stats only: the body weights and scale measures of the period (never asked for another member)
  const [body, setBody] = useState<{ period: Period; summary: BodySummary } | null>(null);

  useEffect(() => {
    if (memberId !== undefined) return;
    let stale = false;
    const { from, to } = periodRange(period, today);
    api.body(from, to)
      .then((summary) => {
        if (!stale) setBody({ period, summary });
      })
      .catch(() => {
        // the body block is a bonus: without it the stats still show
        if (!stale) setBody(null);
      });
    return () => {
      stale = true;
    };
  }, [period, today, attempt, memberId]);

  useEffect(() => {
    let stale = false;
    setError(null);
    const { from, to } = periodRange(period, today);
    (memberId === undefined ? api.stats(from, to) : api.memberStats(memberId, from, to))
      .then((stats) => {
        if (!stale) setData({ period, stats });
      })
      .catch((e: unknown) => {
        if (!stale) setError(e instanceof Error ? e.message : 'erreur');
      });
    return () => {
      stale = true;
    };
  }, [period, today, attempt, memberId]);

  const pick = (p: Period) => {
    savePeriod(p);
    setPeriod(p);
  };
  // the previous period stays on screen, dimmed, while the new one loads
  const loading = !data || data.period !== period;
  const s = data?.stats;
  const range = s ? (s.totals.sessions === 0 && s.all ? 'Aucune séance enregistrée' : `${s.all ? 'Depuis le début, ' : ''}${fmtRange(s.from, s.to, today)}`) : 'Chargement…';

  return (
    <>
      {memberId === undefined && (
        <Top title="Stats" sub={range}>
          <button className="btn btn-quiet btn-sm" onClick={() => go({ name: 'weekly' })}>
            Bilan de la semaine
          </button>
          {ai !== null && (
            <button className="btn btn-quiet btn-sm" onClick={() => go({ name: 'aiAnalysis' })}>
              Analyse IA
            </button>
          )}
        </Top>
      )}

      <div className="seg stats-period" role="group" aria-label="Période">
        {PERIODS.map((p) => (
          <button key={p.key} type="button" aria-pressed={period === p.key} aria-label={p.long} onClick={() => pick(p.key)}>
            {p.label}
          </button>
        ))}
      </div>
      {memberId !== undefined && <p className="muted num stats-range">{range}</p>}

      {error ? (
        <div className="blank">
          <p>Impossible de charger les stats : {error}</p>
          <button className="btn btn-quiet btn-sm" style={{ marginTop: 12 }} onClick={() => setAttempt((n) => n + 1)}>
            Réessayer
          </button>
        </div>
      ) : !s ? (
        <p className="muted">Chargement…</p>
      ) : (
        <div className="weekly" style={loading ? { opacity: 0.5 } : undefined} aria-busy={loading}>
          <Report s={s} />
          {memberId === undefined &&
            body &&
            body.period === data?.period &&
            (hasComposition(body.summary) ? (
              <BodyBlock s={body.summary} />
            ) : (
              // without any scale measure: the body-weight chart as it always was
              <BodyWeightChart entries={body.summary.metrics.weight.values.map((v) => ({ date: v.date, kg: v.value }))} from={s.from} to={s.to} />
            ))}
        </div>
      )}
    </>
  );
}

function Report({ s }: { s: StatsSummary }) {
  const t = s.totals;
  const p = s.previous?.totals;
  const d = s.delta;
  const r = s.regularity;

  if (t.sessions === 0) {
    return (
      <div className="blank">
        {s.all
          ? 'Aucune séance terminée pour l’instant. Les stats se rempliront dès la première.'
          : `Aucune séance sur cette période${p && p.sessions > 0 ? ` (${plural(p.sessions, 'séance')} sur la période d’avant)` : ''}. Essaie une période plus longue.`}
      </div>
    );
  }

  const unit = s.granularity === 'week' ? 'semaine' : 'mois';
  const bars = (value: (b: StatsSummary['buckets'][number]) => number, display: (v: number) => string): Datum[] =>
    s.buckets.map((b) => ({ key: b.start, label: bucketLabel(b, s.granularity), title: bucketTitle(b, s.granularity), value: value(b), display: display(value(b)), faded: b.partial && b.end === s.to }));

  return (
    <>
      <div className="week-stats stats-tiles">
        <Tile label="Séances" value={String(t.sessions)} sub={`${fmtNum(r.sessionsPerWeek)} par semaine${r.plannedPerWeek > 0 ? ` · ${r.plannedPerWeek} prévues` : ''}`} delta={d?.sessions} before={p && String(p.sessions)} abs />
        <Tile label="Volume soulevé" value={fmtInt(t.volumeKg)} unit="kg" delta={d?.volumeKg} before={p && `${fmtInt(p.volumeKg)} kg`} deltaUnit="kg" />
        <Tile label="Répétitions" value={fmtInt(t.reps)} delta={d?.reps} before={p && fmtInt(p.reps)} />
        <Tile label="Séries" value={fmtInt(t.sets)} delta={d?.sets} before={p && fmtInt(p.sets)} />
        <Tile label="Temps d’entraînement" value={fmtHours(t.durationSeconds)} sub={`${fmtHours(t.durationSeconds / t.sessions)} par séance`} delta={d?.durationSeconds} before={p && fmtHours(p.durationSeconds)} />
        <Tile label="XP gagnée" value={fmtInt(t.xp)} delta={d?.xp} before={p && fmtInt(p.xp)} xp />
        <div className="week-stat">
          <span className="lbl">Régularité</span>
          <span className="val num">
            {r.activeWeeks}
            <small>/ {r.weeks} sem.</small>
          </span>
          <span className="muted sub">semaines avec au moins une séance</span>
          <span className="cmp num">
            <span className={`delta ${r.currentStreak > 0 ? 'up' : 'flat'}`}>{r.currentStreak > 0 ? `${plural(r.currentStreak, 'semaine')} d’affilée` : 'série interrompue'}</span>
            <span className="muted">record : {r.longestStreak}</span>
          </span>
        </div>
      </div>
      <p className="muted week-note">
        Volume = charge × répétitions des séries avec haltères.{' '}
        {s.previous ? `Chaque écart compare aux ${s.days} jours d’avant (${fmtRange(s.previous.from, s.previous.to, s.date)}).` : 'Sur tout l’historique, il n’y a pas de période d’avant à comparer.'}
      </p>

      <div className="stats-grid">
        <BarChart
          title="Séances"
          summary={`${fmtNum(r.sessionsPerWeek)} par semaine en moyenne`}
          data={bars((b) => b.sessions, (v) => plural(v, 'séance'))}
          integer
          empty="Aucune séance sur cette période."
        />
        <BarChart
          title="Volume soulevé"
          summary={`${fmtInt(t.volumeKg / s.buckets.length)} kg par ${unit} en moyenne`}
          data={bars((b) => b.volumeKg, (v) => `${fmtInt(v)} kg`)}
          empty="Aucune série avec charge sur cette période."
        />
        <BarChart title="XP gagnée" summary={`${fmtInt(t.xp)} XP sur la période`} data={bars((b) => b.xp, (v) => `${fmtInt(v)} XP`)} tone="score" integer empty="Aucune XP sur cette période." />
        <section className="chart">
          <div className="chart-head">
            <h3>Par séance</h3>
            <p className="chart-read num">{plural(s.workouts.length, 'séance différente', 'séances différentes')}</p>
          </div>
          <SplitBars
            rows={s.workouts.map((w) => ({
              key: w.workoutId === null ? `n:${w.name}` : `i:${w.workoutId}`,
              name: w.name,
              value: w.sessions,
              display: `${w.sessions} fois`,
              detail: `${Math.round((w.sessions / t.sessions) * 100)} % · ${fmtHours(w.durationSeconds)} · ${plural(w.sets, 'série')}${w.volumeKg > 0 ? ` · ${fmtInt(w.volumeKg)} kg` : ''}`,
            }))}
          />
        </section>
      </div>

      <Exercises s={s} />
    </>
  );
}

/** The body weight noted over the period: a curve, or the value alone when there is a single entry; nothing without any. */
function BodyWeightChart({ entries, from, to }: { entries: Pick<BodyWeight, 'date' | 'kg'>[]; from: string; to: string }) {
  if (entries.length === 0) return null;
  const first = entries[0];
  const last = entries[entries.length - 1];
  if (entries.length === 1) {
    return (
      <section className="week-section stats-body">
        <ChartCard title="Poids du corps" read={`le ${fmtDay(first.date)}`}>
          <p className="chart-single num">
            {bodyKgText(first.kg)}
            <small>kg</small>
          </p>
          <p className="muted chart-single-note">Une seule pesée sur cette période : la courbe se dessine à partir de la deuxième.</p>
        </ChartCard>
      </section>
    );
  }
  // with « Tout » the period starts at the first session: weights noted before it widen the axis
  const start = first.date < from ? first.date : from;
  const change = Math.round((last.kg - first.kg) * 10) / 10;
  return (
    <section className="week-section stats-body">
      <LineChart
        title="Poids du corps"
        summary={
          <>
            {bodyKgText(first.kg)} → <b>{bodyKgText(last.kg)} kg</b>
            {change !== 0 && ` (${change > 0 ? '+' : '−'}${bodyKgText(Math.abs(change))})`}
          </>
        }
        points={entries.map((w) => ({ key: w.date, t: dayNumber(w.date), title: fmtDay(w.date), value: w.kg, display: `${bodyKgText(w.kg)} kg` }))}
        domain={[dayNumber(start), dayNumber(to)]}
        startLabel={fmtDay(start)}
        endLabel={fmtDay(to)}
        empty="Aucune pesée sur cette période."
      />
    </section>
  );
}

function Tile({ label, value, unit, sub, delta, before, deltaUnit, abs, xp }: { label: string; value: string; unit?: string; sub?: string; delta?: Delta; before?: string | null; deltaUnit?: string; abs?: boolean; xp?: boolean }) {
  return (
    <div className="week-stat">
      <span className="lbl">{label}</span>
      <span className={`val num${xp ? ' xp' : ''}`}>
        {value}
        {unit && <small>{unit}</small>}
      </span>
      {sub && <span className="muted sub">{sub}</span>}
      {delta && before != null && (
        <span className="cmp num">
          {/* small counts (sessions) read better as a plain difference than as a percentage */}
          <span className={`delta ${deltaTone(delta)}`}>{abs ? fmtDelta({ abs: delta.abs, pct: null }) : fmtDelta(delta, deltaUnit)}</span>
          <span className="muted">avant : {before}</span>
        </span>
      )}
    </div>
  );
}

/** Split by exercise and, for the one picked, its progression session after session. */
function Exercises({ s }: { s: StatsSummary }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [metricKey, setMetricKey] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  if (s.exercises.length === 0) return null;
  const listed = showAll ? s.exercises : s.exercises.slice(0, SHORT_LIST);

  // the exercise picked stays picked when the period changes, as long as it was done in the new one
  const ex: StatsExercise = s.exercises.find((e) => exerciseKey(e) === picked) ?? s.exercises[0];
  const metrics = metricsFor(ex.kind, ex.bodyLoad === true);
  // the session of the best set of the period, for its real load (the latest one when several match)
  const bestPoint = ex.bodyLoad ? [...ex.points].reverse().find((p) => p.best !== null && ex.best !== null && !betterSet(ex.best, p.best)) : undefined;
  const bestText = (bestPoint && fmtRealLoad(ex.best, bestPoint.bodyKg)) || fmtBest(ex.best);
  const metric = metrics.find((m) => m.key === metricKey) ?? metrics[0];
  const fmtValue = (v: number) => `${metric.unit === 'kg' ? fmtNum(v) : fmtInt(v)} ${metric.unit}`;
  const points = ex.points
    .map((p) => ({ p, v: metric.value(p) }))
    .filter((x): x is { p: StatsExercise['points'][number]; v: number } => x.v !== null)
    .map(({ p, v }) => ({
      key: String(p.sessionId),
      t: dayNumber(p.date),
      title: fmtDay(p.date),
      value: v,
      // the top weight is read with the reps done at that weight; the real load with what it is made of
      display: metric.key === 'real' ? fmtRealLoad(p.best, p.bodyKg) ?? fmtValue(v) : metric.key === 'weight' ? fmtBest(p.best) : fmtValue(v),
    }));
  const first = points[0];
  const last = points[points.length - 1];
  const change = first && last && points.length > 1 ? last.value - first.value : null;
  // the real load is long to write out: the header keeps to the figure, the detail shows under the finger
  const short = (x: { value: number; display: string }) => (metric.key === 'real' ? fmtValue(x.value) : x.display);

  return (
    <section className="week-section">
      <h2>Progression par exercice</h2>
      <div className="stats-grid">
        <div ref={card} className="stats-progress">
          <LineChart
            title={ex.name}
            summary={
              change === null ? (
                plural(ex.sessions, 'séance')
              ) : (
                <>
                  {short(first)} → <b>{short(last)}</b>
                </>
              )
            }
            tools={
              <div className="chart-tools">
                <Select
                  aria-label="Exercice"
                  value={exerciseKey(ex)}
                  onChange={setPicked}
                  options={s.exercises.map((e) => ({ value: exerciseKey(e), label: e.name }))}
                />
                <div className="seg" role="group" aria-label="Mesure suivie">
                  {metrics.map((m) => (
                    <button key={m.key} type="button" aria-pressed={m.key === metric.key} onClick={() => setMetricKey(m.key)}>
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            }
            points={points}
            domain={[dayNumber(s.from), dayNumber(s.to)]}
            startLabel={fmtDay(s.from)}
            endLabel={fmtDay(s.to)}
            empty="Aucune série réussie sur cette période."
          />
          <ul className="stats-facts num">
            <li>
              <span className="muted">Meilleure série{bestText !== fmtBest(ex.best) ? ', charge réelle' : ''}</span>
              <b>{bestText}</b>
            </li>
            {s.previous && (
              <li>
                <span className="muted">Période d’avant</span>
                <b>{ex.previousBest ? fmtBest(ex.previousBest) : 'pas fait'}</b>
                {ex.previousBest && ex.best && <span className={`delta ${betterSet(ex.best, ex.previousBest) ? 'up' : betterSet(ex.previousBest, ex.best) ? 'down' : 'flat'}`}>{betterSet(ex.best, ex.previousBest) ? 'en progrès' : betterSet(ex.previousBest, ex.best) ? 'en recul' : 'stable'}</span>}
              </li>
            )}
            <li>
              <span className="muted">Sur la période</span>
              <b>
                {plural(ex.sessions, 'séance')} · {plural(ex.sets, 'série')}
              </b>
            </li>
          </ul>
        </div>
        <section className="chart">
          <div className="chart-head">
            <h3>Par exercice</h3>
            <p className="chart-read num">séries faites · touche pour suivre</p>
          </div>
          <SplitBars
            picked={exerciseKey(ex)}
            onPick={(k) => {
              setPicked(k);
              card.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            }}
            rows={listed.map((e) => ({
              key: exerciseKey(e),
              name: e.name,
              value: e.sets,
              display: plural(e.sets, 'série'),
              detail: e.kind === 'temps' ? `${fmtInt(e.seconds)} s tenues` : e.kind === 'charge' ? `${plural(e.reps, 'rep')} · ${fmtInt(e.volumeKg)} kg · max ${fmtBest(e.best)}` : `${plural(e.reps, 'rep')} · max ${fmtBest(e.best)}`,
            }))}
          />
          {s.exercises.length > SHORT_LIST && (
            <button type="button" className="btn btn-quiet btn-sm split-more" onClick={() => setShowAll(!showAll)}>
              {showAll ? 'Voir moins' : `Voir les ${s.exercises.length} exercices`}
            </button>
          )}
        </section>
      </div>
    </section>
  );
}
