import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createTheme } from '@azrodorza/inkrr';
import { HomeLink, ThemeToggle } from '@azrodorza/inkrr/react';
import { useStore } from '../store';
import type { Exercise, Profile } from '../types';
import { ExerciseAnim } from '../anim/ExerciseAnim';

/** Light / dark, kept on the device under "trainerr-theme" (same name as the boot script in vite.config.ts). */
const theme = createTheme('trainerr');

/** Screen header: title, optional line under it, optional actions, then the round home (when the server has an address for it) and light/dark buttons. */
export function Top({ title, sub, eyebrow, className, children }: { title: ReactNode; sub?: ReactNode; eyebrow?: boolean; className?: string; children?: ReactNode }) {
  const homeHref = useStore((s) => s.boot?.homeHref);
  return (
    <header className={`top${eyebrow ? ' top-eyebrow' : ''}${className ? ` ${className}` : ''}`}>
      <div className="top-title">
        {eyebrow ? <p className="today-date">{title}</p> : <h1>{title}</h1>}
        {sub && <p className="muted num">{sub}</p>}
      </div>
      {children && <div className="top-actions">{children}</div>}
      <div className="top-tools">
        {homeHref && <HomeLink href={homeHref} lang="fr" />}
        <ThemeToggle theme={theme} lang="fr" />
      </div>
    </header>
  );
}

export function LevelBadge({ profile, wide, className }: { profile: Profile; wide?: boolean; className?: string }) {
  const pct = Math.min(100, Math.round((profile.levelXp / profile.levelNeeded) * 100));
  return (
    <div className={`level${wide ? ' wide' : ''}${className ? ` ${className}` : ''}`} aria-label={`Niveau ${profile.level}, ${profile.levelXp} XP sur ${profile.levelNeeded}`}>
      <span className="sticker">Niv. {profile.level}</span>
      <span className="bar">
        <i style={{ width: `${pct}%` }} />
      </span>
      <small className="num">
        {profile.levelXp} / {profile.levelNeeded} XP
      </small>
    </div>
  );
}

export function Media({ exercise, showNotes }: { exercise: Exercise; showNotes?: boolean }) {
  const [reading, setReading] = useState(false);
  const visual = exercise.media ? <img src={exercise.media} alt={exercise.name} /> : exercise.anim ? <ExerciseAnim slug={exercise.anim} title={exercise.name} /> : null;
  return (
    <div className="media">
      {visual ? (
        <div className="visual">{visual}</div>
      ) : (
        <div className="placeholder">
          <b>{exercise.muscles || exercise.name}</b>
          {exercise.notes ? <span>{exercise.notes}</span> : <span className="muted">Ajoute une photo, un gif ou une silhouette dans Exercices.</span>}
        </div>
      )}
      {visual && showNotes && exercise.notes && (
        // where the box is short the instructions are cut: a tap opens them whole
        <button type="button" className="notes" aria-haspopup="dialog" aria-label={`Lire les consignes : ${exercise.name}`} onClick={() => setReading(true)}>
          <span className="notes-text">{exercise.notes}</span>
          <span className="notes-more">Lire</span>
        </button>
      )}
      {reading && <NotesReader exercise={exercise} onClose={() => setReading(false)} />}
    </div>
  );
}

/** The instructions of an exercise in full, over the screen; closes on its button, on Escape or on a tap outside the text. */
function NotesReader({ exercise, onClose }: { exercise: Exercise; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="reader" onClick={onClose}>
      <div className="reader-panel" ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`Consignes : ${exercise.name}`} onClick={(e) => e.stopPropagation()}>
        <div className="swap-head">
          <div>
            <p className="kicker">Consignes</p>
            <h2>{exercise.name}</h2>
          </div>
          <button type="button" className="btn btn-quiet btn-sm" onClick={onClose}>
            Fermer
          </button>
        </div>
        {exercise.muscles && <p className="muted reader-muscles">{exercise.muscles}</p>}
        <p className="reader-text">{exercise.notes}</p>
      </div>
    </div>
  );
}

export function Stepper({
  label,
  value,
  onChange,
  step = 1,
  min = 0,
  max,
  unit,
  format,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  /** none by default */
  max?: number;
  unit?: string;
  format?: (v: number) => string;
}) {
  const round = (v: number) => Math.round(v * 100) / 100;
  return (
    <div className="stepper">
      <span className="lbl">{label}</span>
      <button type="button" aria-label={`${label} : moins`} onClick={() => onChange(Math.max(min, round(value - step)))}>
        −
      </button>
      <span className="val num">
        {format ? format(value) : value}
        {unit && <small>{unit}</small>}
      </span>
      <button type="button" aria-label={`${label} : plus`} onClick={() => onChange(max === undefined ? round(value + step) : Math.min(max, round(value + step)))}>
        +
      </button>
    </div>
  );
}

export function Toggle({ label, value, onChange }: { label: ReactNode; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" className="toggle" aria-pressed={value} onClick={() => onChange(!value)}>
      <i />
      <span>{label}</span>
    </button>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label>
      <span>{label}</span>
      {children}
    </label>
  );
}

/** Two-step confirmation button (no native dialog on the tablet). */
export function Confirm({ label, confirmLabel, onConfirm, className = 'btn btn-quiet danger' }: { label: string; confirmLabel: string; onConfirm: () => void; className?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), 3500);
    return () => window.clearTimeout(t);
  }, [armed]);
  return (
    <button type="button" className={className} onClick={() => (armed ? onConfirm() : setArmed(true))}>
      {armed ? confirmLabel : label}
    </button>
  );
}

/** Clock that updates every 200 ms while `active`. */
export function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}
