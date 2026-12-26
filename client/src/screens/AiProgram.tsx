import { useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError } from '../api';
import { useStore } from '../store';
import { plural } from '../format';
import { Top } from '../components/ui';
import { EquipmentChoice } from '../components/EquipmentChoice';
import { ProgramView } from '../components/ProgramView';
import {
  DISCIPLINE_CHOICES, LEVELS, NOTES_MAX, REMARK_MAX, SESSION_MINUTES,
  KEY_CODES, applyBody, canPilates, draftProgram, goalsFor, notesProblem, programmeBody, programmeDefaults, weekRows, withDiscipline,
  type ProgrammeDiscipline, type ProgrammeForm, type ProgrammeProposal,
} from '../ai';

type Problem = { text: string; code?: string };
const problemOf = (e: unknown): Problem => ({ text: e instanceof Error ? e.message : 'erreur', code: e instanceof ApiError ? e.code : undefined });

/** « Créer avec l’IA ». A short form, a proposal to preview, then replace the programme or add next to it. */
export function AiProgram() {
  const boot = useStore((s) => s.boot)!;
  const hasRun = useStore((s) => s.run !== null);
  const { go, notify, refreshBoot } = useStore();
  const configured = boot.ai?.configured === true;

  const [form, setForm] = useState<ProgrammeForm>(() => programmeDefaults(boot.settings.equipment));
  // what the proposal was built for: it is what the apply route checks the draft against
  const [proposal, setProposal] = useState<{ result: ProgrammeProposal; equipment: ProgrammeForm['equipment']; discipline: ProgrammeDiscipline } | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [applying, setApplying] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  // « Modifier mes réponses »: the form is shown again, the proposal is kept until a new generation replaces it
  const [editing, setEditing] = useState(false);
  const [remarking, setRemarking] = useState(false);
  const [remark, setRemark] = useState('');
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (problem) document.querySelector('.ai-failure')?.scrollIntoView({ block: 'nearest' });
  }, [problem]);
  const remarkBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (remarking) remarkBox.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [remarking]);

  // a request outlives the screen: nothing is set once it is left, and a new visit starts clean
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const set = (patch: Partial<ProgrammeForm>) => {
    setProblem(null);
    setForm((f) => ({ ...f, ...patch }));
  };
  // the reformer gone from the equipment of the request: back to strength, the only discipline left
  const setEquipment = (equipment: ProgrammeForm['equipment']) => {
    setProblem(null);
    setForm((f) => (f.discipline === 'pilates' && !canPilates(equipment) ? withDiscipline({ ...f, equipment }, 'strength') : { ...f, equipment }));
  };
  const setDiscipline = (discipline: ProgrammeDiscipline) => {
    setProblem(null);
    setForm((f) => (f.discipline === discipline ? f : withDiscipline(f, discipline)));
  };

  const generate = async (again?: { previous: ProgrammeProposal['draft']; remark: string }) => {
    const bad = notesProblem(form.notes);
    if (bad) {
      setProblem({ text: bad });
      return;
    }
    setProblem(null);
    setWaiting(true);
    try {
      const result = await api.aiProgramme(programmeBody(form, again));
      if (!alive.current) return;
      setProposal({ result, equipment: form.equipment, discipline: form.discipline });
      setEditing(false);
      setRemarking(false);
      setRemark('');
      setAsking(false);
    } catch (e) {
      if (alive.current) setProblem(problemOf(e));
    } finally {
      if (alive.current) setWaiting(false);
    }
  };

  const apply = async (mode: 'replace' | 'add') => {
    if (!proposal) return;
    setApplying(true);
    setProblem(null);
    try {
      await api.applyAiProgramme(applyBody(proposal.result.draft, mode, proposal.equipment, proposal.discipline));
    } catch (e) {
      if (alive.current) {
        setProblem(problemOf(e));
        setAsking(false);
        setApplying(false);
      }
      return;
    }
    // the write is done: `applying` stays on until the screen is left, so nothing is tappable and nothing is redrawn
    try {
      await refreshBoot();
      notify(mode === 'replace' ? 'Programme remplacé.' : 'Programme ajouté.');
    } catch {
      notify(`${mode === 'replace' ? 'Programme remplacé' : 'Programme ajouté'}, mais la liste n’a pas pu être rechargée : recharge l’application.`, true);
    }
    if (alive.current) go({ name: 'workouts' });
  };

  const program = useMemo(() => (proposal ? draftProgram(proposal.result.draft, proposal.result.exercises) : null), [proposal]);
  const count = boot.workouts.length;

  const back = (
    <button type="button" className="btn btn-quiet" onClick={() => go({ name: 'workouts' })}>
      Retour
    </button>
  );
  const toSettings = (
    <button type="button" className="btn" onClick={() => go({ name: 'settings', page: 'ai' })}>
      Ouvrir les réglages
    </button>
  );

  if (!configured) {
    return (
      <>
        <Top title="Créer avec l’IA">{back}</Top>
        <section className="surface-block ai-prog">
          <p>
            {boot.ai === null
              ? 'Le coach IA est désactivé sur ce serveur.'
              : 'Pour que l’IA te propose un programme, ajoute d’abord la clé de ton service d’IA dans les réglages.'}
          </p>
          {boot.ai !== null && <div className="welcome-actions">{toSettings}</div>}
        </section>
      </>
    );
  }

  const failure = problem && (
    <div className="ai-failure" role="alert">
      <p className="garmin-problem">{problem.text}</p>
      {problem.code && KEY_CODES.includes(problem.code) && <div className="welcome-actions">{toSettings}</div>}
    </div>
  );

  if (proposal && program && !editing) {
    const { draft } = proposal.result;
    return (
      <>
        <Top title="Ton programme" sub={`${plural(draft.workouts.length, 'séance')}, ${plural(draft.schedule.filter((d) => d !== null).length, 'jour')} par semaine`}>
          <button type="button" className="btn btn-quiet" disabled={waiting || applying} onClick={() => { setEditing(true); setProblem(null); setRemarking(false); setAsking(false); }}>
            Modifier mes réponses
          </button>
        </Top>
        <div className="ai-prog">
          <p className="ai-explanation">{draft.explanation}</p>
          <ProgramView program={program} detailed sets />
          <section className="ai-week" aria-label="Ta semaine">
            <h3>La semaine</h3>
            <ul>
              {weekRows(draft).map((r) => (
                <li key={r.day} className={r.name ? '' : 'rest'}>
                  <span>{r.day}</span>
                  <b>{r.name ?? 'Repos'}</b>
                </li>
              ))}
            </ul>
          </section>

          {remarking ? (
            <div className="ai-remark" ref={remarkBox}>
              <label>
                <span>Une remarque pour la nouvelle version (facultatif)</span>
                <textarea className="textarea" rows={3} maxLength={REMARK_MAX} value={remark} placeholder="Ex. : moins de jambes, séances plus courtes" onChange={(e) => setRemark(e.target.value)} />
              </label>
              <div className="welcome-actions">
                <button type="button" className="btn" disabled={waiting} onClick={() => void generate({ previous: draft, remark })}>
                  {waiting ? 'Génération…' : 'Régénérer'}
                </button>
                <button type="button" className="btn btn-quiet" disabled={waiting} onClick={() => setRemarking(false)}>
                  Annuler
                </button>
              </div>
              {waiting && <p className="muted ai-wait" role="status">Ça peut prendre jusqu’à une minute.</p>}
              {failure}
            </div>
          ) : (
            <div className="welcome-actions">
              <button type="button" className="btn btn-quiet" disabled={applying} onClick={() => { setRemarking(true); setAsking(false); }}>
                Régénérer
              </button>
            </div>
          )}

          {asking ? (
            // in the sticky bar: the question stays where the member is looking, whatever the length of the proposal
            <div className="ai-actions ai-confirm" role="group" aria-label="Confirmer le remplacement">
              <p>
                {count > 1 ? `Tes ${count} séances seront supprimées` : 'Ta séance sera supprimée'} et remplacées par ce programme. Tes séances passées gardent leur nom.
              </p>
              <button type="button" className="btn" disabled={applying} onClick={() => void apply('replace')}>
                {applying ? 'Remplacement…' : 'Oui, remplacer'}
              </button>
              <button type="button" className="btn btn-quiet" disabled={applying} onClick={() => setAsking(false)}>
                Annuler
              </button>
            </div>
          ) : (
            !remarking && (
            <div className="ai-actions">
              {failure}
              {count === 0 ? (
                <button type="button" className="btn" disabled={applying || waiting} onClick={() => void apply('add')}>
                  {applying ? 'Enregistrement…' : 'Utiliser ce programme'}
                </button>
              ) : (
                <>
                  {!hasRun && (
                    <button type="button" className="btn" disabled={applying || waiting} onClick={() => { setAsking(true); setRemarking(false); }}>
                      Remplacer mon programme
                    </button>
                  )}
                  <button type="button" className={hasRun ? 'btn' : 'btn btn-quiet'} disabled={applying || waiting} onClick={() => void apply('add')}>
                    {applying ? 'Enregistrement…' : 'Ajouter à côté du mien'}
                  </button>
                </>
              )}
            </div>
            )
          )}
          {hasRun && count > 0 && <p className="muted ai-run-note">Une séance est en cours : ton programme ne peut pas être remplacé pour l’instant.</p>}
        </div>
      </>
    );
  }

  return (
    <>
      <Top title="Créer avec l’IA">
        {proposal && program ? (
          <button type="button" className="btn btn-quiet" disabled={waiting} onClick={() => { setEditing(false); setProblem(null); }}>
            Revoir la proposition
          </button>
        ) : (
          back
        )}
      </Top>
      <form className="ai-prog ai-build" onSubmit={(e) => { e.preventDefault(); if (!waiting) void generate(); }}>
        {canPilates(form.equipment) && (
          <div className="group">
            <span id="ai-discipline">Discipline</span>
            <div className="seg ai-seg ai-seg-2" role="group" aria-labelledby="ai-discipline">
              {DISCIPLINE_CHOICES.map((d) => (
                <button key={d.id} type="button" aria-pressed={form.discipline === d.id} disabled={waiting} onClick={() => setDiscipline(d.id)}>
                  {d.label}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="group">
          <span id="ai-goal">Objectif</span>
          <div className={`seg ai-seg ${form.discipline === 'pilates' ? 'ai-seg-3' : 'ai-seg-2'}`} role="group" aria-labelledby="ai-goal">
            {goalsFor(form.discipline).map((g) => (
              <button key={g.id} type="button" aria-pressed={form.goal === g.id} disabled={waiting} onClick={() => set({ goal: g.id })}>
                {g.label}
              </button>
            ))}
          </div>
        </div>
        <div className="group">
          <span id="ai-level">Niveau</span>
          <div className="seg ai-seg ai-seg-3" role="group" aria-labelledby="ai-level">
            {LEVELS.map((l) => (
              <button key={l.id} type="button" aria-pressed={form.level === l.id} disabled={waiting} onClick={() => set({ level: l.id })}>
                {l.label}
              </button>
            ))}
          </div>
        </div>
        <div className="group">
          <span id="ai-sessions">Séances par semaine</span>
          <div className="stepper">
            <button type="button" aria-label="Séances par semaine : moins" disabled={waiting || form.sessionsPerWeek <= 2} onClick={() => set({ sessionsPerWeek: form.sessionsPerWeek - 1 })}>
              −
            </button>
            <span className="val num">{form.sessionsPerWeek}</span>
            <button type="button" aria-label="Séances par semaine : plus" disabled={waiting || form.sessionsPerWeek >= 6} onClick={() => set({ sessionsPerWeek: form.sessionsPerWeek + 1 })}>
              +
            </button>
          </div>
        </div>
        <div className="group">
          <span id="ai-minutes">Durée d’une séance (minutes)</span>
          <div className="seg ai-seg ai-seg-5" role="group" aria-labelledby="ai-minutes">
            {SESSION_MINUTES.map((m) => (
              <button key={m} type="button" aria-pressed={form.minutes === m} disabled={waiting} onClick={() => set({ minutes: m })}>
                {m}
              </button>
            ))}
          </div>
        </div>
        <div className="group">
          <span>Matériel pour cette demande</span>
          <EquipmentChoice value={form.equipment} onChange={(equipment) => !waiting && setEquipment(equipment)} />
          <p className="muted ai-hint">Ça ne change pas ton matériel dans les réglages.</p>
        </div>
        <label>
          <span>Limites et envies (facultatif)</span>
          <textarea className="textarea" rows={4} maxLength={NOTES_MAX} disabled={waiting} value={form.notes} placeholder="Ex. : genou fragile, envie de travailler les épaules" onChange={(e) => set({ notes: e.target.value })} />
          <small className="muted num ai-count">{form.notes.length} / {NOTES_MAX}</small>
        </label>
        <div className="ai-actions">
          {failure}
          {waiting && (
            <p className="muted ai-wait" role="status">
              Ton service d’IA prépare le programme. Ça peut prendre jusqu’à une minute. Tu peux quitter cet écran, mais le programme ne sera pas gardé.
            </p>
          )}
          <button type="submit" className="btn" disabled={waiting}>
            {waiting ? 'Génération…' : 'Générer'}
          </button>
        </div>
      </form>
    </>
  );
}
