import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../api';
import { useStore } from '../store';
import { analysisDate, FINDING_TAGS, KEY_CODES, orderedSuggestions, type Report, type Suggestion } from '../ai';
import { Top } from '../components/ui';

type Problem = { text: string; code?: string };
const problemOf = (e: unknown): Problem => ({ text: e instanceof Error ? e.message : 'erreur', code: e instanceof ApiError ? e.code : undefined });

/** « Analyse IA ». The member's last 8 weeks read by their AI service, with suggestions to apply or ignore one by one. */
export function AiAnalysis() {
  const boot = useStore((s) => s.boot)!;
  const { go, notify, refreshBoot } = useStore();
  const configured = boot.ai?.configured === true;

  // undefined: still loading the stored report; null: none yet
  const [report, setReport] = useState<Report | null | undefined>(undefined);
  const [waiting, setWaiting] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);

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

  const analyse = async () => {
    setProblem(null);
    setWaiting(true);
    try {
      const next = await api.aiAnalyse();
      if (alive.current) setReport(next);
    } catch (e) {
      if (alive.current) setProblem(problemOf(e));
    } finally {
      if (alive.current) setWaiting(false);
    }
  };

  const decide = async (s: Suggestion, action: 'apply' | 'ignore') => {
    setBusy(s.id);
    try {
      const res = await api.aiSuggestion(s.id, action);
      if (action === 'apply') await refreshBoot();
      if (alive.current) setReport(res.report);
      if (action === 'apply') notify('Suggestion appliquée.');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'erreur');
      // already handled elsewhere: show the report as it is now
      if (e instanceof ApiError && e.code === 'not_pending') api.aiReport().then((r) => alive.current && setReport(r.report)).catch(() => {});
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
    <button type="button" className="btn" onClick={() => go({ name: 'settings' })}>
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
      <button type="button" className={report && !noHistory ? 'btn btn-quiet' : 'btn'} disabled={waiting} onClick={() => void analyse()}>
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
              L’IA lit tes 8 dernières semaines : ton programme (séances et exercices), ton matériel, tes séries et leurs charges, sans ton nom ni aucune information sur les autres. Elle te dit ce qu’elle voit et te propose des changements, que tu appliques ou ignores un par un. Rien ne change sans ton accord.
            </p>
          )}
          {run('Lancer l’analyse', true)}
        </div>
      </>
    );
  }

  return (
    <>
      <Top title="Analyse IA" sub={analysisDate(report.createdAt)}>{back}</Top>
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
                    <p className="ai-sug-state">{s.status === 'applied' ? 'Appliqué' : 'Ignorée'}</p>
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
