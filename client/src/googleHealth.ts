// Body weight imported from Google Health: what the Settings section says. Pure helpers.
import type { GoogleHealthStatus } from './types';

/** `source` of a body weight that came from Google Health. */
export const GOOGLE_HEALTH_SOURCE = 'google-health';

const MONTH_NAMES = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** « aujourd’hui à 14 h 05 », « hier à 9 h 00 », « le 3 décembre » */
export function importWhen(at: number, now: Date = new Date()): string {
  const d = new Date(at);
  const hour = `${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`;
  if (sameDay(d, now)) return `aujourd’hui à ${hour}`;
  if (sameDay(d, new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) return `hier à ${hour}`;
  return `le ${d.getDate() === 1 ? '1er' : d.getDate()} ${MONTH_NAMES[d.getMonth()]}${d.getFullYear() === now.getFullYear() ? '' : ` ${d.getFullYear()}`}`;
}

/** The status sentence of a connected account: the last import and how many weighings came from it. */
export function googleHealthLine(s: Pick<GoogleHealthStatus, 'lastSyncAt' | 'imported'>, now: Date = new Date()): string {
  const count = s.imported === 0 ? 'aucune pesée importée pour l’instant' : `${s.imported} ${s.imported === 1 ? 'pesée importée' : 'pesées importées'}`;
  return s.lastSyncAt === null ? `Pas encore d’import, ${count}.` : `Dernier import ${importWhen(s.lastSyncAt, now)}, ${count}.`;
}

/** Back from Google's consent screen (`?settings=google-health&gh=<outcome>`): what to say, or null when the address is not that. */
export function googleHealthReturn(search: string): { text: string; error: boolean } | null {
  const params = new URLSearchParams(search);
  if (params.get('settings') !== 'google-health') return null;
  switch (params.get('gh')) {
    case 'connected':
      return { text: 'Google Health est connecté.', error: false };
    case 'denied':
      return { text: 'Tu n’as pas donné l’accès : Google Health n’est pas connecté.', error: true };
    case 'state':
      return { text: 'La demande de connexion a expiré. Recommence depuis les réglages.', error: true };
    default:
      return { text: 'Google n’a pas terminé la connexion. Réessaie dans un instant.', error: true };
  }
}
