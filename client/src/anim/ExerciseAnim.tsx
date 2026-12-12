import { useMemo } from 'react';
import { ANIMS, FAR_SEGMENTS, SEGMENTS, pointsOf, type Anim, type Pose, type Prop } from './catalog';

const SPLINES = '0.45 0 0.55 1;0.45 0 0.55 1';
const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Animated figure of an exercise. Renders null if the slug is unknown. */
export function ExerciseAnim({ slug, className, title }: { slug: string | null | undefined; className?: string; title?: string }) {
  const anim = slug ? ANIMS[slug] : undefined;
  const still = useMemo(reduceMotion, []);
  if (!anim) return null;
  return <Figure anim={anim} still={still} className={className} title={title} />;
}

function Figure({ anim, still, className, title }: { anim: Anim; still: boolean; className?: string; title?: string }) {
  const [a, b] = anim.poses;
  const dur = `${anim.dur}s`;
  const keyTimes = `0;${anim.split ?? 0.5};1`;
  const animate = (attr: string, va: string, vb: string) =>
    still ? null : <animate attributeName={attr} values={`${va};${vb};${va}`} keyTimes={keyTimes} dur={dur} calcMode="spline" keySplines={SPLINES} repeatCount="indefinite" />;

  return (
    <svg className={`anim${className ? ` ${className}` : ''}`} viewBox="0 0 200 200" role="img" aria-label={title ?? anim.label}>
      {anim.scene?.map((el, i) =>
        el.t === 'floor' ? (
          <line key={i} className="scene-dim" x1={8} y1={198} x2={192} y2={198} strokeWidth={3} />
        ) : (
          <line key={i} className={el.tone === 'ember' ? 'scene-strong' : 'scene-dim'} x1={el.x1} y1={el.y1} x2={el.x2} y2={el.y2} strokeWidth={el.w ?? 6} />
        ),
      )}
      {SEGMENTS.map((seg, i) => {
        const pa = pointsOf(a, seg);
        const pb = pointsOf(b, seg);
        const far = anim.view === 'side' && FAR_SEGMENTS.has(i);
        return (
          <polyline key={i} className={far ? 'limb far' : 'limb'} points={pa}>
            {animate('points', pa, pb)}
          </polyline>
        );
      })}
      <circle className="head" cx={a.head[0]} cy={a.head[1]} r={11}>
        {animate('cx', String(a.head[0]), String(b.head[0]))}
        {animate('cy', String(a.head[1]), String(b.head[1]))}
      </circle>
      {anim.props?.map((p, i) =>
        p.kind === 'foot' ? (
          <line key={i} className="limb" x1={a[p.at][0]} y1={a[p.at][1]} x2={p.toe[0]} y2={p.toe[1]}>
            {animate('x1', String(a[p.at][0]), String(b[p.at][0]))}
            {animate('y1', String(a[p.at][1]), String(b[p.at][1]))}
          </line>
        ) : (
          <Dumbbell key={i} prop={p} a={a} b={b} dur={dur} keyTimes={keyTimes} still={still} />
        ),
      )}
    </svg>
  );
}

function Dumbbell({ prop, a, b, dur, keyTimes, still }: { prop: Exclude<Prop, { kind: 'foot' }>; a: Pose; b: Pose; dur: string; keyTimes: string; still: boolean }) {
  const [ax, ay] = a[prop.at];
  const [bx, by] = b[prop.at];
  return (
    <g transform={`translate(${ax} ${ay})`}>
      {!still && (
        <animateTransform attributeName="transform" type="translate" values={`${ax} ${ay};${bx} ${by};${ax} ${ay}`} keyTimes={keyTimes} dur={dur} calcMode="spline" keySplines={SPLINES} repeatCount="indefinite" />
      )}
      {prop.kind === 'wheel' ? (
        <>
          <circle className="prop-fill" cx={0} cy={0} r={9} />
          <circle className="prop-hole" cx={0} cy={0} r={3} />
        </>
      ) : prop.orient === 'h' ? (
        <>
          <line className="prop" x1={-11} y1={0} x2={11} y2={0} strokeWidth={4} />
          <circle className="prop-fill" cx={-10} cy={0} r={5} />
          <circle className="prop-fill" cx={10} cy={0} r={5} />
        </>
      ) : (
        <>
          <circle className="prop-fill" cx={0} cy={0} r={7} />
          <circle className="prop-hole" cx={0} cy={0} r={2} />
        </>
      )}
    </g>
  );
}
