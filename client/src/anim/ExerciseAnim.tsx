import { useMemo, type ReactNode } from 'react';
import { ANIMS } from './catalog';
import { FAR_SEGMENTS, SEGMENTS, lerpPose, pointsOf, shapesOf, type Anim, type SceneEl, type Shape } from './core';

const SPLINES = '0.45 0 0.55 1;0.45 0 0.55 1';
const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Animated figure of an exercise. Renders null if the slug is unknown.
 * `frame` (0 = pose A, 1 = pose B) draws a still picture at that point of the movement, without animation.
 */
export function ExerciseAnim({ slug, className, title, frame }: { slug: string | null | undefined; className?: string; title?: string; frame?: number }) {
  const anim = slug ? ANIMS[slug] : undefined;
  const still = useMemo(reduceMotion, []);
  if (!anim) return null;
  return <Figure anim={anim} frame={frame ?? (still ? 0 : undefined)} className={className} title={title} />;
}

type Animate = (attr: string, va: number | string, vb: number | string) => ReactNode;

function Figure({ anim, frame, className, title }: { anim: Anim; frame: number | undefined; className?: string; title?: string }) {
  const still = frame !== undefined;
  const [a, b] = still ? [lerpPose(anim.poses[0], anim.poses[1], frame), anim.poses[1]] : anim.poses;
  const dur = `${anim.dur}s`;
  const keyTimes = `0;${anim.split ?? 0.5};1`;
  const animate: Animate = (attr, va, vb) =>
    still || va === vb ? null : <animate attributeName={attr} values={`${va};${vb};${va}`} keyTimes={keyTimes} dur={dur} calcMode="spline" keySplines={SPLINES} repeatCount="indefinite" />;

  const sa = shapesOf(anim, anim.poses[0], 0);
  const sb = shapesOf(anim, anim.poses[1], 1);
  const layer = (from: Shape[], to: Shape[]) => (still ? from.map((s, i) => lerpShape(s, to[i], frame)) : from).map((s, i) => <ShapeEl key={i} a={s} b={to[i]} animate={animate} />);
  const pick = (k: 'back' | 'props' | 'front') => layer(sa[k], sb[k]);

  return (
    <svg className={`anim${className ? ` ${className}` : ''}`} viewBox="0 0 200 200" role="img" aria-label={title ?? anim.label}>
      {anim.scene?.map((el, i) => <SceneShape key={i} el={el} />)}
      {pick('back')}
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
        {animate('cx', a.head[0], b.head[0])}
        {animate('cy', a.head[1], b.head[1])}
      </circle>
      {pick('props')}
      {pick('front')}
    </svg>
  );
}

function SceneShape({ el }: { el: SceneEl }) {
  if (el.t === 'floor') return <line className="scene-dim" x1={8} y1={198} x2={192} y2={198} strokeWidth={3} />;
  const cls = el.tone === 'ember' ? 'scene-strong' : 'scene-dim';
  if (el.t === 'circle')
    return el.fill ? <circle className="prop-fill" cx={el.cx} cy={el.cy} r={el.r} /> : <circle className={cls} cx={el.cx} cy={el.cy} r={el.r} fill="none" strokeWidth={el.w ?? 4} />;
  return <line className={cls} x1={el.x1} y1={el.y1} x2={el.x2} y2={el.y2} strokeWidth={el.w ?? 6} />;
}

const mix = (x: number, y: number, t: number) => Math.round((x + (y - x) * t) * 100) / 100;
function lerpShape(s: Shape, e: Shape, t: number): Shape {
  if (s.t === 'line' && e.t === 'line') return { ...s, x1: mix(s.x1, e.x1, t), y1: mix(s.y1, e.y1, t), x2: mix(s.x2, e.x2, t), y2: mix(s.y2, e.y2, t) };
  if (s.t === 'circle' && e.t === 'circle') return { ...s, cx: mix(s.cx, e.cx, t), cy: mix(s.cy, e.cy, t) };
  return s;
}

/** One primitive of a prop or a part, animated from its pose-A to its pose-B position. */
function ShapeEl({ a, b, animate }: { a: Shape; b: Shape; animate: Animate }) {
  if (a.t === 'circle' && b.t === 'circle')
    return (
      <circle className={a.cls} cx={a.cx} cy={a.cy} r={a.r} fill={a.fill} strokeWidth={a.w}>
        {animate('cx', a.cx, b.cx)}
        {animate('cy', a.cy, b.cy)}
      </circle>
    );
  if (a.t === 'line' && b.t === 'line')
    return (
      <line className={a.cls} x1={a.x1} y1={a.y1} x2={a.x2} y2={a.y2} strokeWidth={a.w}>
        {animate('x1', a.x1, b.x1)}
        {animate('y1', a.y1, b.y1)}
        {animate('x2', a.x2, b.x2)}
        {animate('y2', a.y2, b.y2)}
      </line>
    );
  return null;
}
