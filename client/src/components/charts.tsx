/**
 * Small SVG charts drawn with the Inkrr tokens (ink, muted, line, surface), so they follow the theme switch.
 * Each one is drawn at the real pixel width of its box (text never scales) and shows the value of a bar or a
 * point in its header on hover or tap, instead of a floating tooltip.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { niceRange, niceTicks } from '../stats';
import { isolatedTrend } from '../body';

export function useWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  return [ref, width];
}

const HEIGHT = 190;
const TOP = 10;
const BOTTOM = 24;
const RIGHT = 6;

/** Axis numbers: « 2 000 », « 0,5 ». */
function fmtTick(v: number): string {
  const s = String(Math.round(v * 100) / 100);
  const [int, dec] = s.split('.');
  return int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (dec ? `,${dec}` : '');
}
const leftFor = (ticks: number[]) => Math.max(...ticks.map((t) => fmtTick(t).length)) * 6.6 + 10;

/** Box of a chart: title on the left, on the right the value under the finger (or the summary when idle). */
export function ChartCard({ title, read, tools, children }: { title: ReactNode; read: ReactNode; tools?: ReactNode; children: ReactNode }) {
  return (
    <section className="chart">
      <div className="chart-head">
        <h3>{title}</h3>
        <p className="chart-read num" aria-live="polite">
          {read}
        </p>
      </div>
      {tools}
      {children}
    </section>
  );
}

export interface Datum {
  key: string;
  /** short label on the axis */
  label: string;
  /** full name, read with the value */
  title: string;
  value: number;
  /** value written out with its unit */
  display: string;
  /** bucket still in progress or cut: drawn lighter */
  faded?: boolean;
}

/** Forgets the bar or point under the finger when the tap lands outside the chart. */
export function useActive(count: number): [number | null, (i: number | null) => void, RefObject<HTMLDivElement | null>] {
  const [active, setActive] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (active === null) return;
    const away = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setActive(null);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [active]);
  return [active !== null && active < count ? active : null, setActive, box];
}

/** Vertical bars from a zero baseline, one per week or month. `tone="score"` is reserved for XP. */
export function BarChart({ title, summary, data, tone = 'ink', integer, empty }: { title: string; summary: ReactNode; data: Datum[]; tone?: 'ink' | 'score'; integer?: boolean; empty: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive, box] = useActive(data.length);
  const max = Math.max(0, ...data.map((d) => d.value));
  const cur = active === null ? null : data[active];

  let body: ReactNode = null;
  if (max <= 0) {
    body = <div className="blank chart-empty">{empty}</div>;
  } else if (width > 0) {
    const ticks = niceTicks(max, 3, integer);
    const top = ticks[ticks.length - 1];
    const left = leftFor(ticks);
    const innerW = Math.max(10, width - left - RIGHT);
    const innerH = HEIGHT - TOP - BOTTOM;
    const band = innerW / data.length;
    const barW = Math.max(2, Math.min(band * 0.68, 40));
    const y = (v: number) => TOP + innerH - (v / top) * innerH;
    // one label every n bars, counted from the latest, so that they never overlap
    const every = Math.max(1, Math.ceil(52 / band));
    body = (
      <svg width={width} height={HEIGHT} role="img" aria-label={`${title} : ${data.map((d) => `${d.title} ${d.display}`).join(', ')}`} onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line className={t === 0 ? 'axis' : 'grid'} x1={left} x2={width - RIGHT} y1={y(t)} y2={y(t)} />
            <text x={left - 8} y={y(t)} dy="0.35em" textAnchor="end">
              {fmtTick(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = left + band * (i + 0.5);
          const h = d.value > 0 ? Math.max(2, (d.value / top) * innerH) : 0;
          const r = Math.min(4, barW / 2, h);
          const x0 = cx - barW / 2;
          const y0 = TOP + innerH - h;
          return (
            <g key={d.key}>
              {h > 0 && (
                <path
                  className={`bar ${tone}${d.faded ? ' faded' : ''}${active !== null && active !== i ? ' dim' : ''}`}
                  d={`M${x0},${y0 + h}V${y0 + r}a${r},${r} 0 0 1 ${r},${-r}h${barW - 2 * r}a${r},${r} 0 0 1 ${r},${r}V${y0 + h}Z`}
                />
              )}
              {(data.length - 1 - i) % every === 0 && (
                <text className={active === i ? 'on' : undefined} x={cx} y={HEIGHT - 6} textAnchor="middle">
                  {d.label}
                </text>
              )}
              <rect className="hit" x={left + band * i} y={0} width={band} height={HEIGHT} onPointerEnter={(e) => e.pointerType === 'mouse' && setActive(i)} onClick={() => setActive(i)} />
            </g>
          );
        })}
      </svg>
    );
  }

  return (
    <ChartCard
      title={title}
      read={
        cur ? (
          <>
            {cur.title} · <b>{cur.display}</b>
          </>
        ) : (
          summary
        )
      }
    >
      <div className="chart-box" ref={box}>
        <div ref={ref}>{body}</div>
      </div>
    </ChartCard>
  );
}

export interface LinePoint {
  key: string;
  /** position in time (any increasing number, here a day count) */
  t: number;
  title: string;
  value: number;
  display: string;
}

/**
 * A line with a dot per session; the vertical axis frames the values instead of starting at zero.
 * With `dots`, those are drawn as small marks on their own (the raw values) and `points` is a line with no dot of its
 * own (their trend), which is what the finger reads.
 */
export function LineChart({ title, summary, tools, points, dots, domain, startLabel, endLabel, empty }: { title: ReactNode; summary: ReactNode; tools?: ReactNode; points: LinePoint[]; dots?: LinePoint[]; domain: [number, number]; startLabel: string; endLabel: string; empty: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive, box] = useActive(points.length);
  const cur = active === null ? null : points[active];

  let body: ReactNode = null;
  if (points.length === 0 && !dots?.length) {
    body = <div className="blank chart-empty">{empty}</div>;
  } else if (width > 0) {
    const values = [...points, ...(dots ?? [])].map((p) => p.value);
    const ticks = niceRange(Math.min(...values), Math.max(...values));
    const lo = ticks[0];
    const hi = ticks[ticks.length - 1];
    const left = leftFor(ticks);
    const innerW = Math.max(10, width - left - RIGHT - 6);
    const innerH = HEIGHT - TOP - BOTTOM;
    const span = Math.max(1, domain[1] - domain[0]);
    const x = (t: number) => left + 6 + ((t - domain[0]) / span) * innerW;
    const y = (v: number) => TOP + innerH - ((v - lo) / (hi - lo)) * innerH;
    const nearest = (clientX: number, svg: SVGSVGElement) => {
      const px = clientX - svg.getBoundingClientRect().left;
      if (points.length === 0) return null;
      let best = 0;
      points.forEach((p, i) => {
        if (Math.abs(x(p.t) - px) < Math.abs(x(points[best].t) - px)) best = i;
      });
      return best;
    };
    body = (
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        aria-label={points.map((p) => `${p.title} ${p.display}`).join(', ')}
        onPointerMove={(e) => e.pointerType === 'mouse' && setActive(nearest(e.clientX, e.currentTarget))}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
        onClick={(e) => setActive(nearest(e.clientX, e.currentTarget))}
      >
        {ticks.map((t, i) => (
          <g key={t}>
            <line className={i === 0 ? 'axis' : 'grid'} x1={left} x2={width - RIGHT} y1={y(t)} y2={y(t)} />
            <text x={left - 8} y={y(t)} dy="0.35em" textAnchor="end">
              {fmtTick(t)}
            </text>
          </g>
        ))}
        <text x={left} y={HEIGHT - 6}>
          {startLabel}
        </text>
        <text x={width - RIGHT} y={HEIGHT - 6} textAnchor="end">
          {endLabel}
        </text>
        {cur && <line className="cursor" x1={x(cur.t)} x2={x(cur.t)} y1={TOP} y2={TOP + innerH} />}
        {dots?.map((p) => <circle key={p.key} className="dot raw" cx={x(p.t)} cy={y(p.value)} r={dots.length > 40 ? 2 : 2.5} />)}
        {/* a trend is daily: a day without one breaks its line instead of bridging the gap */}
        {points.length > 1 && <path className="line" d={points.map((p, i) => `${i === 0 || (dots && p.t - points[i - 1].t > 1) ? 'M' : 'L'}${x(p.t).toFixed(1)},${y(p.value).toFixed(1)}`).join('')} />}
        {dots && isolatedTrend(points).map((i) => active !== i && <circle key={`iso-${points[i].key}`} className="dot" cx={x(points[i].t)} cy={y(points[i].value)} r={3} />)}
        {points.map((p, i) =>
          dots && points.length > 1 && active !== i ? null : <circle key={p.key} className={`dot${active === i ? ' on' : ''}`} cx={x(p.t)} cy={y(p.value)} r={active === i ? 5.5 : points.length > 40 ? 2.5 : 3.5} />,
        )}
        <rect className="hit" x={0} y={0} width={width} height={HEIGHT} />
      </svg>
    );
  }

  return (
    <ChartCard
      title={title}
      tools={tools}
      read={
        cur ? (
          <>
            {cur.title} · <b>{cur.display}</b>
          </>
        ) : (
          summary
        )
      }
    >
      <div className="chart-box" ref={box}>
        <div ref={ref}>{body}</div>
      </div>
    </ChartCard>
  );
}

export interface SplitRow {
  key: string;
  name: string;
  value: number;
  /** written at the end of the line */
  display: string;
  detail?: string;
}

/** Horizontal bars to compare a few named things (workouts, exercises). With `onPick` each line is a button. */
export function SplitBars({ rows, picked, onPick }: { rows: SplitRow[]; picked?: string; onPick?: (key: string) => void }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="split">
      {rows.map((r) => {
        const inner = (
          <>
            <span className="split-name">{r.name}</span>
            <span className="split-val num">{r.display}</span>
            <span className="split-track">
              <i style={{ width: `${Math.max(r.value > 0 ? 1.5 : 0, (r.value / max) * 100)}%` }} />
            </span>
            {r.detail && <span className="split-detail muted num">{r.detail}</span>}
          </>
        );
        return (
          <li key={r.key}>
            {onPick ? (
              <button type="button" className="split-row" aria-pressed={picked === r.key} onClick={() => onPick(r.key)}>
                {inner}
              </button>
            ) : (
              <div className="split-row">{inner}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
