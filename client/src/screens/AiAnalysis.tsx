import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../api';
import { useStore } from '../store';
import { allDoneText, FINDING_TAGS, KEY_CODES, orderedSuggestions, pendingOf, reportTitle, type Report, type Suggestion } from '../ai';
import { Confirm, Top } from '../components/ui';

type Problem = { text: string; code?: string };
const problemOf = (e: unknown): Problem => ({ text: e instanceof Error ? e.message : 'erreur', code: e instanceof ApiError ? e.code : undefined });

/** « Analyse IA ». The member's last 8 weeks read by their AI service, with suggestions to apply or ignore one by one. */
export function AiAnalysis() {
  const boot = useStore((s) => s.boot)!;
  const { go, notify, refreshBoot, analyseAi, resetAiRun } = useStore();
  // the request lives in the store: leaving and reopening the screen does not allow a second one
  const run0 = useStore((s) => s.aiRun);
  const configured = boot.ai?.configured === true;

  // undefined: still loading the stored report; null: none yet
  const [report, setReport] = useState<Report | null | undefined>(undefined);
  const waiting = run0.waiting;
  // the suggestion being decided, or 'all' for « Tout appliquer » / « Tout ignorer »
  const [busy, setBusy] = useState<number | 'all' | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);

  // a fresh visit forgets the result of an earlier run; one still waiting is kept
  useEffect(() => {
    resetAiRun();
  }, [resetAiRun]);
  // the run ends while this screen is open (or was open when it started): its report or its failure
  useEffect(() => {
    if (run0.report) setReport(run0.report);
    setProblem(run0.problem);
  }, [run0.report, run0.problem]);

  // a request outlives the screen: nothing is set once it is left
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!configured) return;
    api
      .aiReport()
      .then((r) => alive.current && setReport(r.report))
      .catch((e: unknown) => {
        if (!alive.current) return;
        setReport(null);
        setProblem(problemOf(e));
      });
  }, [configured]);
  useEffect(() => {
    if (problem) document.querySelector('.ai-failure')?.scrollIntoView({ block: 'nearest' });
  }, [problem]);

  const analyse = () => {
    setProblem(null);
    void analyseAi();
  };

  const reload = () => api.aiReport().then((r) => alive.current && setReport(r.report)).catch(() => {});

  const decide = async (s: Suggestion, action: 'apply' | 'ignore') => {
    if (!report) return;
    setBusy(s.id);
    try {
      const res = await api.aiSuggestion(s.id, action, report.createdAt);
      if (alive.current) setReport(res.report);
      if (action === 'apply') {
        // the change is saved: a failed reload of the lists never leaves the card pending
        try {
          await refreshBoot();
          notify('Suggestion appliquée.');
        } catch {
          notify('Suggestion appliquée, mais la liste n’a pas pu être rechargée : recharge l’application.', true);
        }
      } else {
        // the home card counts what is still pending
        void refreshBoot().catch(() => {});
      }
    } catch (e) {
      notify(e instanceof Error ? e.message : 'erreur', true);
      // a newer report replaced this one, or the card was handled elsewhere: show the report as it is now
      if (e instanceof ApiError && (e.code === 'outdated' || e.code === 'not_pending')) void reload();
    } finally {
      if (alive.current) setBusy(null);
    }
  };

  /** « Tout appliquer » / « Tout ignorer »: every pending suggestion, each one through the same check as a single tap. */
  const decideAll = async (action: 'apply' | 'ignore') => {
    if (!report || busy !== null) return;
    const count = pendingOf(report).length;
    setBusy('all');
    try {
      const res = await api.aiSuggestionsAll(action, report.createdAt);
      if (alive.current) setReport(res.report);
      const said = allDoneText(action, count, res.outdated.length);
      try {
        await refreshBoot();
        notify(said.text, said.error);
      } catch {
        notify(`${said.text} La liste n’a pas pu être rechargée : recharge l’application.`, true);
      }
    } catch (e) {
      notify(e instanceof Error ? e.message : 'erreur', true);
      if (e instanceof ApiError && e.code === 'outdated') void reload();
    } finally {
      if (alive.current) setBusy(null);
    }
  };

  const back = (
    <button type="button" className="btn btn-quiet btn-sm" onClick={() => go({ name: 'stats' })}>
      ‹ Stats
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
        <Top title="Analyse IA">{back}</Top>
        <section className="surface-block ai-prog">
          <p>
            {boot.ai === null
              ? 'Le coach IA est désactivé sur ce serveur.'
              : 'Pour que l’IA analyse tes performances, ajoute d’abord la clé de ton service d’IA dans les réglages.'}
          </p>
          {boot.ai !== null && <div className="welcome-actions">{toSettings}</div>}
        </section>
      </>
    );
  }

  if (report === undefined) {
    return (
      <>
        <Top title="Analyse IA" sub="Chargement…">{back}</Top>
      </>
    );
  }

  const noHistory = problem?.code === 'no_history';
  const failure = problem && !noHistory && (
    <div className="ai-failure" role="alert">
      <p className="garmin-problem">{problem.text}</p>
      {problem.code && KEY_CODES.includes(problem.code) && <div className="welcome-actions">{toSettings}</div>}
    </div>
  );
  const run = (label: string, sticky: boolean) => (
    <div className={sticky ? 'ai-actions' : 'ai-actions ai-actions-end'}>
      {failure}
      {waiting && (
        <p className="muted ai-wait" role="status">
          Ton service d’IA lit tes 8 dernières semaines. Ça peut prendre jusqu’à une minute. Tu peux quitter cet écran.
        </p>
      )}
      <button type="button" className={report && !noHistory ? 'btn btn-quiet' : 'btn'} disabled={waiting} onClick={analyse}>
        {waiting ? 'Analyse…' : label}
      </button>
    </div>
  );

  if (noHistory || !report) {
    return (
      <>
        <Top title="Analyse IA">{back}</Top>
        <div className="ai-prog">
          {noHistory ? (
            <p className="blank" role="alert">{problem!.text}</p>
          ) : (
            <p>
              L’IA lit tes 8 dernières semaines : ton programme (séances, exercices, repos et consignes), ton matériel avec tes barres et tes disques, ton dernier poids de corps si tu l’as noté, tes séries et leurs charges, sans ton nom ni aucune information sur les autres. Elle te dit ce qu’elle voit et te propose des changements, que tu appliques ou ignores un par un. Rien ne change sans ton accord.
            </p>
          )}
          {run('Lancer l’analyse', true)}
        </div>
      </>
    );
  }

  return (
    <>
      <Top title="Analyse IA" sub={reportTitle(report)}>{back}</Top>
      <div className="ai-prog">
        <p className="ai-explanation">{report.summary}</p>

        {report.findings.length > 0 && (
          <section className="ai-findings" aria-label="Constats">
            <h2>Ce qu’elle a vu</h2>
            <ul>
              {report.findings.map((f, i) => (
                <li key={i}>
                  <span className="ai-tag">{FINDING_TAGS[f.kind]}</span>
                  <p>{f.text}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="ai-suggestions" aria-label="Suggestions">
          <h2>Suggestions</h2>
          {pendingOf(report).length > 1 && (
            <div className="ai-sug-all">
              {busy === 'all' ? (
                <button type="button" className="btn" disabled>
                  …
                </button>
              ) : (
                <Confirm label="Tout appliquer" confirmLabel={`Oui, appliquer les ${pendingOf(report).length}`} className="btn" onConfirm={() => void decideAll('apply')} />
              )}
              <button type="button" className="btn btn-quiet" disabled={busy !== null || waiting} onClick={() => void decideAll('ignore')}>
                Tout ignorer
              </button>
            </div>
          )}
          {report.suggestions.length === 0 ? (
            <p className="muted">Rien à changer pour l’instant.</p>
          ) : (
            <ul>
              {orderedSuggestions(report.suggestions).map((s) => (
                <li key={s.id} className={`ai-sug ${s.status}`}>
                  <b className="ai-sug-label">{s.label}</b>
                  <p className="ai-sug-reason">{s.reason}</p>
                  {s.status === 'pending' ? (
                    <div className="ai-sug-actions">
                      <button type="button" className="btn" disabled={busy !== null || waiting} onClick={() => void decide(s, 'apply')}>
                        {busy === s.id ? '…' : 'Appliquer'}
                      </button>
                      <button type="button" className="btn btn-quiet" disabled={busy !== null || waiting} onClick={() => void decide(s, 'ignore')}>
                        Ignorer
                      </button>
                    </div>
                  ) : (
                    <p className="ai-sug-state">{s.status === 'applied' ? 'Appliquée' : 'Ignorée'}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {run('Refaire l’analyse', false)}
      </div>
    </>
  );
}
