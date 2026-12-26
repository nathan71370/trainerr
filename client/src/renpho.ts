// The Renpho scale link: what the Settings section says. Pure helpers.
import type { RenphoAuto, RenphoStatus } from './types';

export const RENPHO_UNAVAILABLE = 'L’import depuis la balance Renpho n’est pas installé sur ce serveur.';
/** under the connect form: Renpho keeps one session per account */
export const RENPHO_CONNECT_SIGNS_OUT = 'Relier la balance te déconnecte de l’app Renpho sur ton téléphone.';

/** « Lecture automatique »: how often the server reads by itself */
export const RENPHO_AUTO_CHOICES: { value: RenphoAuto; label: string }[] = [
  { value: 'daily', label: 'Chaque nuit' },
  { value: 'weekly', label: 'Chaque semaine' },
  { value: 'manual', label: 'Jamais' },
];

/** What the chosen setting costs the member: each read signs their phone app out (one session per Renpho account). */
export function renphoAutoText(auto: RenphoAuto): string {
  return auto === 'manual'
    ? 'Aucune lecture automatique. Appuie sur Synchroniser quand tu veux tes mesures : cela te déconnecte de l’app Renpho sur ton téléphone.'
    : 'Renpho n’accepte qu’une connexion par compte : chaque lecture automatique te déconnecte de l’app Renpho sur ton téléphone. Elle a lieu la nuit, entre 3 h et 5 h.';
}

/** « à l’instant », « il y a 12 min », « il y a 2 h », « il y a 3 j » */
function ago(at: number, now: Date): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - at) / 60_000));
  if (minutes < 1) return 'à l’instant';
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `il y a ${hours} h` : `il y a ${Math.floor(hours / 24)} j`;
}

/** The one-line state: « Non reliée », « Reliée · dernière lecture il y a 2 h · 41 pesées », or the error when there is one. */
export function renphoStateText(s: RenphoStatus, now: Date = new Date()): string {
  if (!s.available) return RENPHO_UNAVAILABLE;
  if (s.lastError) return s.lastError;
  if (!s.connected) return 'Non reliée';
  if (s.lastSyncAt === null) return 'Reliée · pas encore de lecture';
  const count = s.measures === 0 ? 'aucune pesée' : `${s.measures} ${s.measures === 1 ? 'pesée' : 'pesées'}`;
  return `Reliée · dernière lecture ${ago(s.lastSyncAt, now)} · ${count}`;
}
