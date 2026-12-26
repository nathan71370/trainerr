import { useEffect, useRef, useState } from 'react';
import { selectExercise, useStore } from '../store';
import { Confirm, Field, Media, Toggle, Top } from '../components/ui';
import type { Exercise, Mode } from '../types';
import { ANIM_LIST } from '../anim/catalog';
import { ExerciseAnim } from '../anim/ExerciseAnim';
import { EquipmentChoice } from '../components/EquipmentChoice';
import { ExerciseFilter, LibraryResults, initialFilter } from '../components/ExerciseFilter';
import { EQUIPMENT_LABELS, GROUP_LABELS, type LibraryFilter } from '../library';

export function Exercises() {
  const boot = useStore((s) => s.boot)!;
  const go = useStore((s) => s.go);
  const profile = boot.settings.equipment;
  const [filter, setFilter] = useState<LibraryFilter>(() => initialFilter(profile, boot.exercises));
  // the card stays for the whole visit once shown, so ticking "À la maison" does not make it vanish
  const [asking, setAsking] = useState(profile === null);
  const hadProfile = useRef(profile !== null);
  useEffect(() => {
    // first choice made in the card: "Mon matériel" turns on, as it would on the next visit
    if (profile !== null && !hadProfile.current) {
      hadProfile.current = true;
      setFilter((f) => ({ ...f, mineOnly: true }));
    }
  }, [profile]);

  return (
    <>
      <Top title="Exercices">
        <button className="btn" onClick={() => go({ name: 'exercise', id: null })}>
          Nouvel exercice
        </button>
      </Top>
      {asking && (
        <section className="surface-block equip-card">
          <h3>Dis-nous ce que tu as, on te montre ce qui te va.</h3>
          <EquipmentChoice />
          {profile !== null && (
            <button type="button" className="btn equip-done" onClick={() => setAsking(false)}>
              C’est bon
            </button>
          )}
        </section>
      )}
      <div className="library">
        <ExerciseFilter filter={filter} onChange={setFilter} profile={profile} all={boot.exercises} />
        <LibraryResults all={boot.exercises} filter={filter} onChange={setFilter} profile={profile} onPick={(ex) => go({ name: 'exercise', id: ex.id })} />
      </div>
    </>
  );
}

/** Rendered for any id: a catalogue exercise opens read-only, the others in the editor. */
export function ExerciseEdit({ id }: { id: number | null }) {
  const exercise = useStore((s) => selectExercise(s, id));
  if (exercise?.builtin) return <CatalogueSheet exercise={exercise} />;
  return <ExerciseForm key={id ?? 'new'} id={id} exercise={exercise} />;
}

/** A catalogue exercise is shared by every member: shown, never edited. */
function CatalogueSheet({ exercise }: { exercise: Exercise }) {
  const details = [exercise.mode === 'time' ? 'au temps' : '', exercise.load === 'springs' ? 'résistance en ressorts' : exercise.weighted ? 'avec charge' : '', exercise.unilateral ? 'par côté' : ''].filter(Boolean);
  return (
    <>
      <Top title={exercise.name}>
        <p className="muted small">Exercice du catalogue</p>
      </Top>
      <ul className="tags" aria-label="Groupe et matériel">
        {exercise.group && <li className="pill">{GROUP_LABELS[exercise.group]}</li>}
        {exercise.equipment.map((t) => (
          <li key={t} className="pill">
            {EQUIPMENT_LABELS[t]}
          </li>
        ))}
      </ul>
      <div className="form catalogue">
        <div className="group">
          <span>Muscles travaillés</span>
          <p>
            {exercise.muscles || 'Non renseignés'}
            {details.length > 0 && <span className="muted"> · {details.join(' · ')}</span>}
          </p>
        </div>
        {(exercise.media || exercise.anim) && <Media exercise={exercise} />}
        {exercise.notes && (
          <div className="group">
            <span>Comment faire</span>
            <p className="catalogue-notes">{exercise.notes}</p>
          </div>
        )}
      </div>
    </>
  );
}

function ExerciseForm({ id, exercise }: { id: number | null; exercise: Exercise | undefined }) {
  const { go, saveExercise, deleteExercise, notify } = useStore();
  const [name, setName] = useState(exercise?.name ?? '');
  const [muscles, setMuscles] = useState(exercise?.muscles ?? '');
  const [mode, setMode] = useState<Mode>(exercise?.mode ?? 'reps');
  const [weighted, setWeighted] = useState(exercise?.weighted ?? false);
  const [unilateral, setUnilateral] = useState(exercise?.unilateral ?? false);
  const [notes, setNotes] = useState(exercise?.notes ?? '');
  const [anim, setAnim] = useState<string | null>(exercise?.anim ?? null);
  const isLocal = !!exercise?.media && exercise.media.startsWith('/media/');
  const [mediaUrl, setMediaUrl] = useState(exercise?.media && !isLocal ? exercise.media : '');
  const [file, setFile] = useState<File | null>(null);
  const [removeMedia, setRemoveMedia] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const preview = file ? URL.createObjectURL(file) : removeMedia ? null : mediaUrl.trim() || (isLocal ? exercise?.media : null);

  const save = async () => {
    if (!name.trim()) {
      notify('Donne un nom à l’exercice.', true);
      return;
    }
    setSaving(true);
    try {
      await saveExercise(
        id,
        { name: name.trim(), muscles: muscles.trim(), mode, weighted, unilateral, notes: notes.trim(), anim, mediaUrl: file ? undefined : removeMedia ? null : mediaUrl.trim() || (isLocal ? undefined : null) },
        file,
        removeMedia,
      );
      notify('Exercice enregistré.');
      go({ name: 'exercises' });
    } catch (e) {
      notify(e instanceof Error ? e.message : 'erreur', true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Top title={id === null ? 'Nouvel exercice' : exercise?.name}>
        <button className="btn btn-quiet" onClick={() => go({ name: 'exercises' })}>
          Annuler
        </button>
        <button className="btn" disabled={saving} onClick={() => void save()}>
          Enregistrer
        </button>
      </Top>
      <div className="form">
        <Field label="Nom">
          <input className="field" type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Squat gobelet" />
        </Field>
        <Field label="Muscles travaillés">
          <input className="field" type="text" value={muscles} onChange={(e) => setMuscles(e.target.value)} placeholder="Quadriceps, fessiers" />
        </Field>
        <div className="group">
          <span>Se compte en</span>
          <div className="seg" style={{ justifySelf: 'start' }}>
            <button type="button" aria-pressed={mode === 'reps'} onClick={() => setMode('reps')}>
              Répétitions
            </button>
            <button type="button" aria-pressed={mode === 'time'} onClick={() => setMode('time')}>
              Secondes tenues
            </button>
          </div>
        </div>
        <Toggle label="Avec une charge (haltère, lest)" value={weighted} onChange={setWeighted} />
        <Toggle label="Un côté à la fois (droite puis gauche)" value={unilateral} onChange={setUnilateral} />
        <Field label="Comment faire">
          <textarea className="textarea" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Position de départ, trajet, erreurs à éviter." />
        </Field>

        <div className="group">
          <span>Silhouette animée</span>
          <div className="anim-picker">
            <button type="button" className="none" aria-pressed={anim === null} onClick={() => setAnim(null)}>
              Aucune
            </button>
            {ANIM_LIST.map((a) => (
              <button key={a.slug} type="button" aria-pressed={anim === a.slug} onClick={() => setAnim(a.slug)}>
                <ExerciseAnim slug={a.slug} title={a.label} />
                {a.label}
              </button>
            ))}
          </div>
          <p className="muted hint">
            Une photo ou un gif, s’il y en a un, passe devant la silhouette.
          </p>
        </div>

        <div className="group">
          <span>Photo ou gif</span>
          {preview && (
            <div className="media" style={{ aspectRatio: '16 / 9', maxWidth: 520 }}>
              <img src={preview} alt="" />
            </div>
          )}
          <div className="row">
            <input
              ref={fileInput}
              type="file"
              accept="image/png,image/jpeg,image/gif,image/webp"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                setFile(f);
                if (f) {
                  setMediaUrl('');
                  setRemoveMedia(false);
                }
              }}
            />
            <button type="button" className="btn btn-quiet" onClick={() => fileInput.current?.click()}>
              {file ? `Fichier : ${file.name}` : 'Choisir un fichier'}
            </button>
            {(preview || file) && (
              <button
                type="button"
                className="btn btn-quiet btn-sm"
                onClick={() => {
                  setFile(null);
                  setMediaUrl('');
                  setRemoveMedia(true);
                  if (fileInput.current) fileInput.current.value = '';
                }}
              >
                Retirer le visuel
              </button>
            )}
          </div>
          <Field label="ou l’adresse d’un gif en ligne">
            <input
              className="field" type="url"
              value={mediaUrl}
              placeholder="https://…/exercice.gif"
              onChange={(e) => {
                setMediaUrl(e.target.value);
                setRemoveMedia(false);
                if (e.target.value) setFile(null);
              }}
            />
          </Field>
        </div>

        {id !== null && (
          <div className="row" style={{ marginTop: 24, justifyContent: 'flex-end' }}>
            <Confirm
              label="Supprimer l’exercice"
              confirmLabel="Oui, supprimer (retiré des séances)"
              onConfirm={() => {
                void deleteExercise(id).then(() => {
                  notify('Exercice supprimé.');
                  go({ name: 'exercises' });
                });
              }}
            />
          </div>
        )}
      </div>
    </>
  );
}
