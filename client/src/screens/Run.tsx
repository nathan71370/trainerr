import { useEffect, useRef, useState } from 'react';
import { useStore, type Summary as SummaryData } from '../store';
import { currentPage, loginHref } from '../account';
import { disciplineSetsLine, fmtClock, fmtDuration, fmtSprings, fmtTarget, fmtWeight } from '../format';
import { finalBeep, primeAudio, tick } from '../sound';
import { LevelBadge, Media, Stepper, useNow } from '../components/ui';
import { SwapSheet } from '../components/SwapSheet';
import { adviceFor, canLoad, earnedXp, prepFor, rideSeconds, setMarks, setResult, startSprings, startValue, warmupLines, type Prep, type RunState, type Step } from '../runner';
import { platesFor, platesLine } from '../plates';
import { MAX_MINUTES } from '../editor';
import { MAX_SPRINGS, type Exercise, type Gear, type Implement, type PerformedSet } from '../types';

/** « Barre 20 kg · par côté : 10 + 2,5 » for a weight on an implement, or null when there is nothing to say (no bar or no discs declared). */
function platesText(kg: number, implement: Implement, gear: Gear): string | null {
  const plates = platesFor(kg, implement, gear);
  return plates ? platesLine(plates, implement) : null;
}

export function Run() {
  const boot = useStore((s) => s.boot)!;
  const run = useStore((s) => s.run)!;
  const { steps: getSteps, endWarmup, completeSet, skipRest, extendRest, skipExercise, swapExercise, abandon, finish, notify } = useStore();
  const steps = getSteps();
  const step = steps[run.stepIndex];
  const exercise = step ? boot.exercises.find((e) => e.id === step.exerciseId) : undefined;
  const workout = boot.workouts.find((w) => w.id === run.workoutId);
  const signedOut = useStore((s) => s.signedOut);
  const saveFailed = useStore((s) => s.saveFailed);
  const saving = useStore((s) => s.saving);
  const now = useNow(true);
  const [swapping, setSwapping] = useState(false);

  useWakeLock();

  if (signedOut) {
    // the run is kept on the device: once signed in again, it is saved
    return (
      <div className="run">
        <div className="run-summary">
          <p className="kicker">Séance terminée</p>
          {workout && <h1>{workout.name}</h1>}
          <p className="expired-note">Session expirée. Reconnecte-toi pour enregistrer ta séance.</p>
          <a className="big expired-login" href={loginHref(signedOut, currentPage())}>
            Se reconnecter
          </a>
        </div>
      </div>
    );
  }

  if (run.phase === 'done' && run.log.length > 0) {
    // finished: being sent, or kept on the device after a failed save until "Réessayer" gets it through
    return (
      <div className="run">
        <div className="run-summary">
          <p className="kicker">Séance terminée</p>
          {workout && <h1>{workout.name}</h1>}
          {saveFailed ? (
            <>
              <p className="expired-note">La séance n’a pas pu être enregistrée.</p>
              <button className="big" disabled={saving} onClick={() => void finish()}>
                {saving ? 'Envoi…' : 'Réessayer'}
              </button>
              <AbandonUnsaved onAbandon={abandon} />
            </>
          ) : (
            <p className="muted">Enregistrement…</p>
          )}
        </div>
      </div>
    );
  }

  // superset: the exercise this set chains into with no rest
  const chained = step?.chain ? steps[run.stepIndex + 1] : undefined;
  const chainedExercise = chained ? boot.exercises.find((e) => e.id === chained.exerciseId) : undefined;
  // change of exercise: what is needed to set up the weights during the break; before a superset, for both exercises
  // (there is no break between them to prepare the second one)
  const doneOf = (id: number) => run.log.filter((l) => l.exerciseId === id);
  const prep = step && exercise ? prepFor(steps, run.stepIndex, exercise, boot.lastPerformance[String(exercise.id)], doneOf(exercise.id)) : null;
  const chainedPrep = chainedExercise ? prepFor(steps, run.stepIndex + 1, chainedExercise, boot.lastPerformance[String(chainedExercise.id)], doneOf(chainedExercise.id)) : null;
  const preps: TitledPrep[] = [
    ...(prep ? [{ prep, title: chainedExercise && exercise ? exercise.name : null }] : []),
    ...(chainedPrep && chainedExercise ? [{ prep: chainedPrep, title: chainedExercise.name }] : []),
  ];

  if (!step || !exercise || !workout) {
    // the session was cleared in the meantime
    return (
      <div className="run">
        <div className="run-summary">
          <h1>Plus rien à faire</h1>
          <p className="muted">La séance n’a plus d’exercice valide.</p>
          <button className="big quiet" onClick={abandon}>Retour</button>
        </div>
      </div>
    );
  }

  if (run.phase === 'warmup') {
    return (
      <div className="run">
        <div className="run-bar">
          <QuitButton onQuit={abandon} />
          <Marks steps={steps} run={run} />
          <XpLive sets={0} />
          <span className="clock num">{fmtClock(Math.round((now - run.startedAt) / 1000))}</span>
        </div>
        <WarmupView
          lines={warmupLines(workout.warmup)}
          firstExercise={chainedExercise ? `${exercise.name} puis ${chainedExercise.name}, en superset` : exercise.name}
          preps={preps}
          gear={boot.settings.gear}
          onDone={endWarmup}
        />
      </div>
    );
  }

  const nextStep = steps[run.stepIndex + 1];
  const elapsed = Math.round((now - run.startedAt) / 1000);
  // replaced for this session: the exercise the program had here
  const planned = step.plannedExerciseId === undefined ? null : boot.exercises.find((e) => e.id === step.plannedExerciseId) ?? null;

  if (swapping) {
    return (
      <div className="run">
        <SwapSheet
          current={exercise}
          planned={planned}
          all={boot.exercises}
          profile={boot.settings.equipment}
          inSession={new Set(workout.items.map((it) => it.exerciseId).concat(steps.map((s) => s.exerciseId)))}
          onPick={(ex) => {
            swapExercise(ex.id);
            setSwapping(false);
            notify(planned && ex.id === planned.id ? `Retour à ${ex.name}.` : `${ex.name} pour cette séance. Ton programme ne change pas.`);
          }}
          onClose={() => setSwapping(false)}
        />
      </div>
    );
  }

  return (
    <div className="run">
      <div className="run-bar">
        <QuitButton onQuit={abandon} onFinishEarly={run.log.length > 0 ? () => void finish() : undefined} />
        <Marks steps={steps} run={run} />
        <span className="muted num count">
          {run.log.length}/{steps.length}
        </span>
        <XpLive sets={run.log.length} />
        <span className="clock num">{fmtClock(elapsed)}</span>
      </div>

      {run.phase === 'rest' ? (
        <RestView
          endsAt={run.restEndsAt ?? now}
          now={now}
          nextLabel={
            chainedExercise
              ? `${exercise.name} puis ${chainedExercise.name}, en superset · tour ${step.setIndex + 1}`
              : `${exercise.name}, série ${step.setIndex + 1} sur ${step.setCount}`
          }
          preps={preps}
          gear={boot.settings.gear}
          onSkip={skipRest}
          onExtend={() => extendRest(30)}
          onSwap={() => setSwapping(true)}
        />
      ) : (
        <WorkView
          // one per step: a set that follows with no rest (rest 0, superset) starts afresh, also on the same exercise
          key={`${step.itemIndex}-${step.exerciseId}-${step.setIndex}`}
          step={step}
          exercise={exercise}
          exerciseName={exercise.name}
          mode={exercise.mode}
          unilateral={exercise.unilateral}
          weighted={exercise.weighted}
          loadable={canLoad(exercise)}
          platesOf={(kg) => platesText(kg, step.implement, boot.settings.gear)}
          suggestLoad={adviceFor(exercise, step, boot.lastPerformance[String(exercise.id)])?.kind === 'load'}
          lastSets={boot.lastPerformance[String(exercise.id)]}
          previousInRun={doneOf(exercise.id)}
          media={<Media exercise={exercise} showNotes />}
          now={now}
          onDone={(r) => {
            primeAudio();
            completeSet(r);
          }}
          onSkipExercise={skipExercise}
          onSwap={() => setSwapping(true)}
          superset={
            step.partner === undefined
              ? null
              : chainedExercise
                ? `Superset · enchaîne sur ${chainedExercise.name}, sans repos`
                : steps[run.stepIndex - 1]?.chain
                  ? 'Superset · repos après cette série'
                  : 'Superset'
          }
          insteadOf={planned?.name ?? null}
          hasNext={!!nextStep}
        />
      )}
    </div>
  );
}

/** Way out of a run the server keeps refusing: dropped from the device after a confirmation. */
function AbandonUnsaved({ onAbandon }: { onAbandon: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button className="btn btn-quiet abandon-unsaved" onClick={() => setAsking(true)}>
        Abandonner cette séance
      </button>
    );
  }
  return (
    <div className="abandon-confirm" role="group" aria-label="Abandonner cette séance">
      <p>Cette séance ne sera pas enregistrée.</p>
      <div className="row">
        <button className="btn btn-quiet danger" onClick={onAbandon}>
          Abandonner
        </button>
        <button className="btn btn-quiet" onClick={() => setAsking(false)}>
          Annuler
        </button>
      </div>
    </div>
  );
}

/** Session progress: one mark per set, grouped by exercise (the two exercises of a superset make one group). A set done is filled in the XP yellow: it is XP earned. */
function Marks({ steps, run }: { steps: Step[]; run: RunState }) {
  const marks = setMarks(steps, run);
  const last = marks.lastIndexOf('done');
  return (
    <span className="marks" role="img" aria-label={`${run.log.length} séries faites sur ${steps.length}`}>
      {marks.map((m, i) => (
        <i key={i} className={`${m}${i === last ? ' newest' : ''}${i > 0 && steps[i].group !== steps[i - 1].group ? ' group' : ''}`} />
      ))}
    </span>
  );
}

/** The XP the session is worth so far. It grows and pops at each validated set; dashed and empty before the first. */
function XpLive({ sets }: { sets: number }) {
  const xp = earnedXp(sets);
  // no pop when a session in progress is reopened: only when the number changes under the eyes
  const shown = useRef(xp);
  if (xp === 0) {
    return (
      <span className="xp-live empty num" aria-label="Pas encore d’XP gagnée">
        +0 XP
      </span>
    );
  }
  return (
    <span key={xp} className={`sticker xp-live num${xp !== shown.current ? ' gained' : ''}`} aria-label={`${xp} XP gagnée pour l’instant`}>
      +{xp} XP
    </span>
  );
}

function QuitButton({ onQuit, onFinishEarly }: { onQuit: () => void; onFinishEarly?: () => void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => setOpen(false), 8000);
    return () => window.clearTimeout(t);
  }, [open]);
  if (!open) {
    return (
      <button className="quit" onClick={() => setOpen(true)}>
        ← Quitter
      </button>
    );
  }
  return (
    <span className="row" style={{ gap: 8 }}>
      {onFinishEarly && (
        <button className="btn btn-sm" onClick={onFinishEarly}>
          Terminer ici
        </button>
      )}
      <button className="btn btn-quiet btn-sm danger" onClick={onQuit}>
        Abandonner
      </button>
      <button className="btn btn-quiet btn-sm" onClick={() => setOpen(false)}>
        Continuer
      </button>
    </span>
  );
}

/** `title`: the exercise the card is about, when two cards are shown (before a superset). */
type TitledPrep = { prep: Prep; title: string | null };

function PrepCards({ preps, gear }: { preps: TitledPrep[]; gear: Gear }) {
  return (
    <>
      {preps.map((p, i) => (
        <PrepCard key={i} prep={p.prep} title={p.title} gear={gear} />
      ))}
    </>
  );
}

/** During the break before a new exercise: the weight (or the springs) to set up (with the discs to put on), what was done last time and the note of the workout. */
function PrepCard({ prep, title, gear }: { prep: Prep | null; title?: string | null; gear: Gear }) {
  if (!prep) return null;
  const a = prep.advice;
  // only under « Prépare N kg »: with an advice the weight is about to change, and an added load is not made of discs
  const plates = !a && !prep.added && prep.weight !== null ? platesText(prep.weight, prep.implement, gear) : null;
  const head = !a
    ? null
    : a.kind === 'raise'
      ? 'Monte la charge'
      : a.kind === 'load'
        ? a.from > 0 ? 'Monte le lest' : 'Ajoute du lest'
        : a.kind === 'beyond'
          ? 'Une rép de plus'
          : `Tiens ${a.seconds} s`;
  const why = !a
    ? null
    : a.kind === 'raise'
      ? `Haut de la fourchette sur toutes les séries.${a.restartAt !== null ? ` Repars vers ${a.restartAt} répétitions.` : ''}`
      : a.kind === 'load'
        ? a.from > 0 ? `Objectif atteint avec ${fmtWeight(a.from)}.` : `${a.best} répétitions au poids du corps : quelques kilos en plus, moins de répétitions.`
        : a.kind === 'beyond'
          ? 'Haut de la fourchette sur toutes les séries.'
          : 'Objectif tenu sur toutes les séries.';
  return (
    <div className={`prep${a ? ' raise' : ''}`}>
      {title && <p className="prep-title">{title}</p>}
      {head ? (
        <p className="prep-head">{head}</p>
      ) : (
        prep.weight !== null && (
          <p className="prep-head num">
            {prep.added ? 'Lest : ' : 'Prépare '}
            <b>{fmtWeight(prep.weight)}</b>
          </p>
        )
      )}
      {prep.springs !== null && (
        <p className="prep-head num">
          Prépare <b>{fmtSprings(prep.springs)}</b>
        </p>
      )}
      {plates && <p className="prep-plates num">{plates}</p>}
      {prep.lastLine && (
        <p className="prep-last num">
          Dernière fois : <b>{prep.lastLine}</b>
        </p>
      )}
      {why && <p className="prep-why">{why}</p>}
      {prep.note && <p className="prep-note">{prep.note}</p>}
    </div>
  );
}

function WarmupView({ lines, firstExercise, preps, gear, onDone }: { lines: string[]; firstExercise: string; preps: TitledPrep[]; gear: Gear; onDone: () => void }) {
  return (
    <div className="run-body" style={{ gridTemplateColumns: '1fr', gridTemplateRows: '1fr' }}>
      <div className="run-main">
        <h1 className="run-ex">Échauffement</h1>
        <p className="run-set">Deux minutes, sans forcer. Enchaîne sans repos.</p>
        <ol className="warmup">
          {lines.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ol>
        <p className="next-up">
          Ensuite : <b>{firstExercise}</b>
        </p>
        <PrepCards preps={preps} gear={gear} />
        <div className="run-actions">
          <button className="big" onClick={onDone}>
            {lines.length > 0 ? 'Je suis chaud, on attaque' : 'Commencer'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface WorkProps {
  step: Step;
  /** what the set is counted and loaded with: springs get their stepper, the bike counts minutes */
  exercise: Pick<Exercise, 'mode' | 'load' | 'discipline' | 'defaultSprings'>;
  exerciseName: string;
  mode: 'reps' | 'time';
  unilateral: boolean;
  weighted: boolean;
  /** bodyweight repetitions: a load can be added */
  loadable: boolean;
  /** the discs to put on for a weight, already written out; null when there is nothing to say */
  platesOf: (kg: number) => string | null;
  /** last time earned an added load: its field is shown without being asked */
  suggestLoad: boolean;
  lastSets?: { date: string; sets: PerformedSet[] };
  previousInRun: PerformedSet[];
  media: React.ReactNode;
  now: number;
  onDone: (r: PerformedSet) => void;
  onSkipExercise: () => void;
  onSwap: () => void;
  /** in a superset: what happens after this set, already written out */
  superset: string | null;
  /** name of the exercise of the program when this one replaces it for the session */
  insteadOf: string | null;
  hasNext: boolean;
}

function WorkView({ step, exercise, exerciseName, mode, unilateral, weighted, loadable, platesOf, suggestLoad, lastSets, previousInRun, media, now, onDone, onSkipExercise, onSwap, superset, insteadOf, hasNext }: WorkProps) {
  const lastSame = lastSets?.sets[step.setIndex];
  // the bike: a duration in minutes, the clock still mm:ss
  const cardio = exercise.discipline === 'cardio';
  // off strength, no progression: the timer aims at the item's own target; the bike in whole minutes
  const [value, setValue] = useState(() => {
    const v = startValue(step, mode, lastSets, exercise.discipline === 'strength');
    return cardio && mode === 'time' ? rideSeconds(v) : v;
  });
  const [weight, setWeight] = useState<number>(
    // the weight follows what was really lifted: the previous set, otherwise the last session, otherwise the program
    previousInRun.at(-1)?.weight ?? lastSame?.weight ?? lastSets?.sets.at(-1)?.weight ?? step.weight ?? 0,
  );
  // added load on a bodyweight exercise: the one of the previous set, otherwise of the same set last time; 0 = none
  const [lest, setLest] = useState<number>(previousInRun.length > 0 ? previousInRun.at(-1)!.weight ?? 0 : lastSame?.weight ?? 0);
  const [lestOpen, setLestOpen] = useState(lest > 0 || suggestLoad);
  const kgText = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1).replace('.', ','));
  const plates = weighted ? platesOf(weight) : null;
  // a reformer: springs in place of kilograms, from the last set done of that exercise
  const onSprings = exercise.load === 'springs';
  const [springs, setSprings] = useState(() => startSprings(step, exercise, previousInRun, lastSets));

  // timer for timed exercises
  const [timerStart, setTimerStart] = useState<number | null>(null);
  const timerDone = useRef(false);
  const elapsedT = timerStart === null ? 0 : Math.min(value, (now - timerStart) / 1000);
  const remaining = Math.max(0, value - elapsedT);
  useEffect(() => {
    if (timerStart === null || timerDone.current) return;
    if (remaining <= 0) {
      timerDone.current = true;
      finalBeep();
    }
  }, [remaining, timerStart]);

  const offStrength = lastSets && lastSets.sets.length > 0 ? disciplineSetsLine(lastSets.sets, exercise) : null;
  const lastLine = lastSets && lastSets.sets.length > 0 && (
    <p className="last num">
      Dernière fois :{' '}
      <b>
        {offStrength ?? (
          <>
            {lastSets.sets.map((s) => (mode === 'time' ? `${s.seconds ?? '–'} s` : s.reps ?? '–')).join(' · ')}
            {lastSets.sets[0].weight ? ` @ ${fmtWeight(lastSets.sets[0].weight)}` : ''}
          </>
        )}
      </b>
    </p>
  );

  return (
    // a note, the superset line, the discs or the springs stepper take a line each: on a phone the figure gives them its height, so the main button stays in view
    <div className={`run-body${step.note || plates || superset || onSprings ? ' with-extra' : ''}${onSprings ? ' on-springs' : ''}`}>
      <div className="run-main">
        <h1 className="run-ex">{exerciseName}</h1>
        <p className="run-set num">
          Série <b>{step.setIndex + 1}</b> sur {step.setCount}
          {unilateral && ' · chaque côté'}
          {weighted && step.weight !== null && (
            <>
              {' · '}
              <b>{fmtWeight(step.weight)}</b>
            </>
          )}
        </p>
        {superset && <p className="run-superset">{superset}</p>}
        {step.note && <p className="run-note">{step.note}</p>}
        {insteadOf && <p className="run-instead">À la place de {insteadOf}, pour cette séance</p>}

        <div className="giant-wrap">
          {mode === 'time' ? (
            <button
              className="giant num"
              style={timerStart !== null && remaining <= 0 ? { color: 'var(--muted)' } : undefined}
              onClick={() => {
                if (timerStart === null) {
                  primeAudio();
                  timerDone.current = false;
                  setTimerStart(Date.now());
                }
              }}
              aria-label={timerStart === null ? 'Lancer le chrono' : 'Chrono en cours'}
            >
              {fmtClock(timerStart === null ? value : remaining)}
            </button>
          ) : (
            <div className="giant num">{fmtTarget(step, mode)}</div>
          )}
          <p className="giant-label">
            {mode === 'time'
              ? timerStart === null ? 'Touche pour lancer le chrono' : remaining <= 0 ? (cardio ? 'Terminé !' : 'Tenu !') : cardio ? 'Pédale' : 'Tiens la position'
              : step.targetMin === null && step.targetMax === null ? 'répétitions, au maximum' : 'répétitions visées'}
          </p>
          {lastLine}
        </div>

        <div className="steppers">
          {mode === 'time' && cardio ? (
            <Stepper label="Durée" value={value / 60} step={1} min={1} max={MAX_MINUTES} unit="min" onChange={(v) => { setValue(v * 60); setTimerStart(null); timerDone.current = false; }} />
          ) : mode === 'time' ? (
            <Stepper label="Objectif" value={value} step={5} min={5} unit="s" onChange={(v) => { setValue(v); setTimerStart(null); timerDone.current = false; }} />
          ) : (
            <Stepper label="Faites" value={value} step={1} min={0} onChange={setValue} />
          )}
          {onSprings && <Stepper label="Ressorts" value={springs} step={1} min={0} max={MAX_SPRINGS} onChange={setSprings} />}
          {weighted && <Stepper label="Charge" value={weight} step={1} min={0} unit="kg" format={kgText} onChange={setWeight} />}
          {loadable && lestOpen && <Stepper label="Lest" value={lest} step={1} min={0} unit="kg" format={kgText} onChange={setLest} />}
        </div>
        {plates && <p className="run-plates num">{plates}</p>}

        <div className="run-actions">
          <button
            className="big"
            onClick={() =>
              onDone(
                setResult(exercise, mode !== 'time' ? value : cardio ? rideSeconds(timerStart === null ? value : elapsedT) : Math.round(timerStart === null ? value : elapsedT), {
                  weight: weighted ? weight : loadable && lestOpen && lest > 0 ? lest : null,
                  springs,
                }),
              )
            }
          >
            {hasNext ? 'Terminé' : 'Terminer la séance'}
          </button>
        </div>
        <div className="run-links">
          <button className="linkish" onClick={onSwap}>
            Remplacer
          </button>
          <button className="linkish" onClick={onSkipExercise} aria-label={superset ? 'Passer le superset' : 'Passer cet exercice'}>
            {loadable && !lestOpen ? 'Passer' : superset ? 'Passer le superset' : 'Passer cet exercice'}
          </button>
          {loadable && !lestOpen && (
            <button className="linkish" onClick={() => setLestOpen(true)}>
              Ajouter du lest
            </button>
          )}
        </div>
      </div>
      {media}
    </div>
  );
}

function RestView({ endsAt, now, nextLabel, preps, gear, onSkip, onExtend, onSwap }: { endsAt: number; now: number; nextLabel: string; preps: TitledPrep[]; gear: Gear; onSkip: () => void; onExtend: () => void; onSwap: () => void }) {
  const total = useRef(Math.max(1, endsAt - now));
  const remainingMs = endsAt - now;
  const remaining = Math.ceil(remainingMs / 1000);
  const over = remainingMs <= 0;
  const frac = Math.max(0, Math.min(1, remainingMs / Math.max(total.current, endsAt - now)));
  if (endsAt - now > total.current) total.current = endsAt - now;

  // beeps at 3, 2, 1 then a ring at 0 (once each)
  const lastBeeped = useRef<number | null>(null);
  useEffect(() => {
    if (over) {
      if (lastBeeped.current !== 0) {
        lastBeeped.current = 0;
        finalBeep();
      }
      return;
    }
    if (remaining <= 3 && lastBeeped.current !== remaining) {
      lastBeeped.current = remaining;
      tick();
    }
  }, [remaining, over]);

  const R = 46;
  const C = 2 * Math.PI * R;
  return (
    <div className="run-body" style={{ gridTemplateColumns: '1fr', gridTemplateRows: '1fr' }}>
      <div className="run-main" style={{ alignItems: 'center' }}>
        <p className={`rest-label${over ? ' over' : ''}`}>
          {over ? 'C’est reparti' : 'Repos'}
        </p>
        <div className={`giant-wrap`}>
          <div className={`ring${over ? ' over' : ''}`}>
            <svg viewBox="0 0 100 100" aria-hidden="true">
              <circle className="track" cx="50" cy="50" r={R} />
              <circle className="fill" cx="50" cy="50" r={R} strokeDasharray={C} strokeDashoffset={C * (1 - frac)} />
            </svg>
            <div className="giant num">
              {over ? `+${fmtClock(-remainingMs / 1000)}` : fmtClock(remaining)}
            </div>
          </div>
          <p className="next-up">
            Ensuite : <b>{nextLabel}</b>
          </p>
          <PrepCards preps={preps} gear={gear} />
        </div>
        <div className="run-actions" style={{ width: '100%' }}>
          <button className="big quiet" onClick={onExtend}>
            +30 s
          </button>
          <button className={over ? 'big resume' : 'big'} onClick={onSkip}>
            {over ? 'Reprendre' : 'Passer le repos'}
          </button>
        </div>
        <button className="linkish" onClick={onSwap}>
          Remplacer l’exercice
        </button>
      </div>
    </div>
  );
}

export function Summary({ summary }: { summary: SummaryData }) {
  const closeSummary = useStore((s) => s.closeSummary);
  const levelUp = summary.profile.level > summary.previousLevel;
  return (
    <div className="run">
      <div className="run-summary">
        <p className="kicker">{levelUp ? `Niveau ${summary.profile.level} atteint !` : 'Séance terminée'}</p>
        <h1>{summary.workoutName}</h1>
        <div className="xp-gain num">
          +{summary.xp}
          <small>XP</small>
        </div>
        <LevelBadge profile={summary.profile} wide />
        <div className="facts num">
          <span>
            <b>{summary.setsDone}</b> {summary.setsDone > 1 ? 'séries' : 'série'}
          </span>
          <span>
            <b>{fmtDuration(summary.durationSeconds)}</b>
          </span>
          <span>
            <b>{summary.profile.sessions}</b> {summary.profile.sessions > 1 ? 'séances' : 'séance'} au total
          </span>
        </div>
        {summary.hints.length > 0 && (
          <ul className="hints">
            {summary.hints.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        )}
        <button className="big" onClick={closeSummary}>
          Retour à l’accueil
        </button>
      </div>
    </div>
  );
}

/** Keeps the tablet screen on during the workout. */
function useWakeLock() {
  useEffect(() => {
    let lock: { release(): Promise<void> } | null = null;
    let cancelled = false;
    const request = async () => {
      try {
        const wl = (navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock;
        if (!wl || document.visibilityState !== 'visible') return;
        const l = await wl.request('screen');
        if (cancelled) void l.release();
        else lock = l;
      } catch {
        /* not supported or denied */
      }
    };
    void request();
    const onVis = () => {
      if (document.visibilityState === 'visible') void request();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      void lock?.release();
    };
  }, []);
}
