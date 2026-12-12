import { useStore } from '../store';
import { WEEKDAYS } from '../types';
import { GarminSection } from './GarminSection';
import { Top } from '../components/ui';

const REST_CHOICES = [60, 90, 120, 150, 180];

export function Settings() {
  const boot = useStore((s) => s.boot)!;
  const { setRest, setSchedule, notify } = useStore();
  const { settings, schedule, workouts } = boot;

  const onDay = (i: number, value: string) => {
    const days = [...schedule];
    days[i] = value === '' ? null : Number(value);
    void setSchedule(days).catch((e) => notify(e instanceof Error ? e.message : 'erreur', true));
  };

  return (
    <>
      <Top title="Réglages" />
      <div className="form settings">
        <section className="surface-block">
          <h3>Repos entre chaque série, pour tous les exercices</h3>
          <div className="rest-choices">
            {REST_CHOICES.map((s) => (
              <button key={s} type="button" aria-pressed={settings.restSeconds === s} onClick={() => void setRest(s)}>
                {s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`}
              </button>
            ))}
          </div>
          <p className="muted hint">
            1:30 est un bon défaut pour les mouvements avec charge ; tu peux prolonger de 30 s pendant la séance.
          </p>
        </section>

        <section className="surface-block">
          <h3>Programme de la semaine</h3>
          <div className="sched">
            {WEEKDAYS.map((d, i) => (
              <label key={d} className="day">
                <span>{d}</span>
                <span className="select">
                <select value={schedule[i] ?? ''} onChange={(e) => onDay(i, e.target.value)}>
                  <option value="">Repos</option>
                  {workouts.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                      {w.subtitle ? ` — ${w.subtitle}` : ''}
                    </option>
                  ))}
                </select>
                </span>
              </label>
            ))}
          </div>
        </section>

        <GarminSection />
      </div>
    </>
  );
}
