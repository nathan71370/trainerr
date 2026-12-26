import { useState } from 'react';
import { plural } from '../format';
import { dayNumber, fmtDay } from '../stats';
import {
  CHIP_LABELS,
  KEY_METRICS,
  METRIC_LABELS,
  NOT_ENOUGH,
  ZONE_LABELS,
  changeText,
  changeTone,
  chartMetrics,
  kgText,
  lastMeasureText,
  loadBodyMetric,
  metricText,
  saveBodyMetric,
  unitOf,
  valueText,
  zoneScale,
} from '../body';
import { LineChart, useActive, useWidth } from './charts';
import type { BodyMetric, BodySummary, BodyZoneSummary } from '../types';

/** A change with its unit, in the app's « better » mark when it is one (never a colour on the weight). */
function Change({ metric, change }: { metric: BodyMetric; change: number }) {
  const text = changeText(metric, change);
  const unit = unitOf(metric);
  return <span className={`delta ${changeTone(metric, change) === 'better' ? 'up' : 'flat'}`}>{text === '=' || !unit ? text : `${text} ${unit}`}</span>;
}

/**
 * « Corps », in one's own stats: the latest trend of each body figure with its change over the period, one figure
 * drawn (weigh-ins and their trend), then per zone the muscle trend above the sets trained each week. Private.
 */
export function BodyBlock({ s }: { s: BodySummary }) {
  const figures = KEY_METRICS.filter((m) => s.metrics[m].latest !== null);
  const charted = chartMetrics(s);
  return (
    <section className="week-section body-block">
      <h2>Corps</h2>
      {figures.length > 0 && (
        <div className="week-stats body-figures">
          {figures.map((m) => {
            const { latest, change } = s.metrics[m];
            return (
              <div key={m} className="week-stat">
                <span className="lbl">{METRIC_LABELS[m]}</span>
                <span className="val num">
                  {valueText(m, latest!)}
                  {unitOf(m) && <small>{unitOf(m)}</small>}
                </span>
                <span className="cmp num">{change === null ? <span className="muted">{NOT_ENOUGH}</span> : <Change metric={m} change={change} />}</span>
              </div>
            );
          })}
        </div>
      )}
      <div className="stats-grid body-grid">
        {charted.length > 0 && <MetricChart s={s} metrics={charted} />}
        {s.zones.length > 0 && <Zones s={s} />}
      </div>
      {s.lastMeasureAt !== null && <p className="muted body-last">Dernière pesée : {lastMeasureText(s.lastMeasureAt)}</p>}
    </section>
  );
}

/** One figure at a time, picked by chip: each weigh-in as a small mark, the 7-day trend as the line. */
function MetricChart({ s, metrics }: { s: BodySummary; metrics: BodyMetric[] }) {
  const [picked, setPicked] = useState<BodyMetric | null>(loadBodyMetric);
  const metric = picked !== null && metrics.includes(picked) ? picked : metrics[0];
  const { values, trend, latest } = s.metrics[metric];
  const pick = (m: BodyMetric) => {
    saveBodyMetric(m);
    setPicked(m);
  };
  return (
    <div className="body-chart">
      <LineChart
        title={METRIC_LABELS[metric]}
        summary={latest === null ? plural(values.length, 'pesée') : <>tendance <b>{metricText(metric, latest)}</b></>}
        tools={
          metrics.length > 1 && (
            <div className="chips body-chips" role="group" aria-label="Mesure affichée">
              {metrics.map((m) => (
                <button key={m} type="button" className="chip" aria-pressed={m === metric} onClick={() => pick(m)}>
                  {CHIP_LABELS[m]}
                </button>
              ))}
            </div>
          )
        }
        points={trend.map((v) => ({ key: v.date, t: dayNumber(v.date), title: fmtDay(v.date), value: v.value, display: `tendance ${metricText(metric, v.value)}` }))}
        dots={values.map((v) => ({ key: v.date, t: dayNumber(v.date), title: fmtDay(v.date), value: v.value, display: metricText(metric, v.value) }))}
        domain={[dayNumber(s.from), dayNumber(s.to)]}
        startLabel={fmtDay(s.from)}
        endLabel={fmtDay(s.to)}
        empty="Aucune pesée sur cette période."
      />
    </div>
  );
}

function Zones({ s }: { s: BodySummary }) {
  // one scale for the three zones, so that their bars compare
  const maxSets = Math.max(1, ...s.zones.flatMap((z) => z.weeks.map((w) => w.sets)));
  return (
    <section className="chart body-zones">
      <div className="chart-head">
        <h3>Par zone</h3>
        <p className="chart-read">ligne : muscle · barres : séries par semaine</p>
      </div>
      {s.zones.map((z) => (
        <Zone key={z.zone} z={z} maxSets={maxSets} />
      ))}
      {s.uncountedSets > 0 && <p className="muted body-uncounted">{plural(s.uncountedSets, 'série non classée', 'séries non classées')}</p>}
    </section>
  );
}

const LINE_H = 52;
const GAP = 10;
const BAR_H = 34;
const LABELS = 18;
const ZONE_H = LINE_H + GAP + BAR_H + LABELS;

/** A zone: its muscle trend week by week, and right under it, in the same slots, the sets done on it. */
function Zone({ z, maxSets }: { z: BodyZoneSummary; maxSets: number }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive, box] = useActive(z.weeks.length);
  const cur = active === null ? null : z.weeks[active];
  const known = z.weeks.flatMap((w) => (w.muscleKg === null ? [] : [w.muscleKg]));

  let chart = null;
  if (width > 0 && z.weeks.length > 0) {
    const band = width / z.weeks.length;
    const cx = (i: number) => band * (i + 0.5);
    const [lo, hi] = known.length > 0 ? zoneScale(known) : [0, 1];
    const y = (kg: number) => 4 + (LINE_H - 8) * (1 - (kg - lo) / (hi - lo));
    // a week without a trend breaks the line
    let path = '';
    z.weeks.forEach((w, i) => {
      if (w.muscleKg === null) return;
      path += `${i > 0 && z.weeks[i - 1].muscleKg !== null ? 'L' : 'M'}${cx(i).toFixed(1)},${y(w.muscleKg).toFixed(1)}`;
    });
    const barW = Math.max(2, Math.min(band * 0.62, 18));
    const base = LINE_H + GAP + BAR_H;
    chart = (
      <svg width={width} height={ZONE_H} role="img" aria-label={`${ZONE_LABELS[z.zone]} : ${z.weeks.map((w) => `semaine du ${fmtDay(w.start)}, ${w.muscleKg === null ? '' : `${kgText(w.muscleKg)}, `}${plural(w.sets, 'série')}`).join(' ; ')}`} onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}>
        {cur && <line className="cursor" x1={cx(active!)} x2={cx(active!)} y1={0} y2={base} />}
        <path className="line" d={path} />
        {z.weeks.map((w, i) => (w.muscleKg === null ? null : <circle key={w.start} className={`dot${active === i ? ' on' : ''}`} cx={cx(i)} cy={y(w.muscleKg)} r={active === i ? 4.5 : 2.5} />))}
        <line className="axis" x1={0} x2={width} y1={base} y2={base} />
        {z.weeks.map((w, i) => {
          const h = w.sets > 0 ? Math.max(2, (w.sets / maxSets) * BAR_H) : 0;
          const r = Math.min(3, barW / 2, h);
          const x0 = cx(i) - barW / 2;
          return h > 0 ? <path key={w.start} className={`bar${active !== null && active !== i ? ' dim' : ''}`} d={`M${x0},${base}V${base - h + r}a${r},${r} 0 0 1 ${r},${-r}h${barW - 2 * r}a${r},${r} 0 0 1 ${r},${r}V${base}Z`} /> : null;
        })}
        <text x={0} y={ZONE_H - 4}>
          {fmtDay(z.weeks[0].start)}
        </text>
        <text x={width} y={ZONE_H - 4} textAnchor="end">
          {fmtDay(z.weeks[z.weeks.length - 1].start)}
        </text>
        {z.weeks.map((w, i) => (
          <rect key={w.start} className="hit" x={band * i} y={0} width={band} height={ZONE_H} onPointerEnter={(e) => e.pointerType === 'mouse' && setActive(i)} onClick={() => setActive(i)} />
        ))}
      </svg>
    );
  }

  return (
    <div className="zone">
      <div className="zone-head num" aria-live="polite">
        <b className="zone-name">{ZONE_LABELS[z.zone]}</b>
        {cur ? (
          <span className="chart-read">
            sem. du {fmtDay(cur.start)} · {cur.muscleKg !== null && <b>{kgText(cur.muscleKg)} · </b>}
            {plural(cur.sets, 'série')}
          </span>
        ) : (
          <>
            {z.latestKg !== null && <span className="zone-kg">{kgText(z.latestKg)}</span>}
            {z.change !== null ? <Change metric="muscle" change={z.change} /> : z.latestKg !== null && <span className="muted zone-note">{NOT_ENOUGH}</span>}
          </>
        )}
      </div>
      <div className="chart-box" ref={box}>
        <div ref={ref}>{chart}</div>
      </div>
      {z.zone !== 'trunk' && z.left !== null && z.right !== null && (
        <p className="muted zone-sides num">
          G {valueText('muscle', z.left)} · D {valueText('muscle', z.right)} kg
        </p>
      )}
    </div>
  );
}
