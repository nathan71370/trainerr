import { useRef, useState } from 'react';
import { useStore } from '../store';
import { EQUIPMENT_LABELS } from '../library';
import { switchMode, withExtra } from '../equipment';
import { EQUIPMENT, GYM_EXTRAS, type Equipment, type EquipmentProfile } from '../types';

const TAGS = EQUIPMENT.filter((t) => t !== 'bodyweight');

/**
 * Gym (everything but the reformer, its box and the bike, ticked under "J’ai aussi") or home (tick what you own; bodyweight always counts). Saved at each change.
 * With `value` and `onChange` it is controlled instead: nothing is saved (the programme builder's own request).
 */
export function EquipmentChoice({ value, onChange }: { value?: EquipmentProfile; onChange?: (p: EquipmentProfile) => void } = {}) {
  const controlled = value !== undefined && onChange !== undefined;
  const saved = useStore((s) => s.boot!.settings.equipment);
  const { setEquipment, notify } = useStore();
  // local copy so quick taps do not wait for the reload of each save
  const [own, setProfile] = useState<EquipmentProfile | null>(saved);
  const profile = controlled ? value : own;
  // one save at a time, in tap order, so the last tap is the one that stays
  const queue = useRef<Promise<void>>(Promise.resolve());
  const home = profile?.mode === 'home' ? profile.items : null;
  const gymExtras = profile?.mode === 'gym' ? (profile.extras ?? []) : null;

  const save = (next: EquipmentProfile) => {
    if (controlled) {
      onChange(next);
      return;
    }
    setProfile(next);
    queue.current = queue.current.then(() => setEquipment(next)).catch((e) => {
      // not saved: show what is saved again, not the choice that failed
      setProfile(useStore.getState().boot?.settings.equipment ?? null);
      notify(e instanceof Error ? e.message : 'erreur', true);
    });
  };
  const toggle = (tag: Equipment) => {
    if (!home) return;
    const items = home.includes(tag) ? home.filter((t) => t !== tag) : EQUIPMENT.filter((t) => t === tag || home.includes(t));
    save({ mode: 'home', items });
  };
  // a tap on the mode already chosen changes nothing (the extras ticked stay); a switch keeps what both modes share
  const choose = (mode: 'gym' | 'home') => {
    if (profile?.mode !== mode) save(switchMode(profile, mode));
  };

  return (
    <div className="equip">
      <div className="equip-modes">
        <button type="button" className="equip-mode" aria-pressed={profile?.mode === 'gym'} onClick={() => choose('gym')}>
          <b>Salle de sport</b>
          <span>Tout le matériel de musculation d’une salle.</span>
        </button>
        <button type="button" className="equip-mode" aria-pressed={home !== null} onClick={() => choose('home')}>
          <b>À la maison</b>
          <span>Coche ce que tu as.</span>
        </button>
      </div>
      {gymExtras && profile && (
        <div className="equip-extras">
          <p className="equip-extras-title">J’ai aussi</p>
          <ul className="equip-list" aria-label="J’ai aussi">
            {GYM_EXTRAS.map((t) => (
              <li key={t}>
                <button type="button" className="equip-item" aria-pressed={gymExtras.includes(t)} onClick={() => save(withExtra(profile, t, !gymExtras.includes(t)))}>
                  <i aria-hidden="true" />
                  <span>{EQUIPMENT_LABELS[t]}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {home && (
        <ul className="equip-list" aria-label="Ton matériel">
          <li>
            <span className="equip-item" aria-disabled="true">
              <i aria-hidden="true" className="on" />
              <span>{EQUIPMENT_LABELS.bodyweight}</span>
              <small className="muted">toujours inclus</small>
            </span>
          </li>
          {TAGS.map((t) => (
            <li key={t}>
              <button type="button" className="equip-item" aria-pressed={home.includes(t)} onClick={() => toggle(t)}>
                <i aria-hidden="true" />
                <span>{EQUIPMENT_LABELS[t]}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
