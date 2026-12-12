import type { GarminStatus } from './types';

/** Status sentence and label of the upload button (null = nothing to send, so no button). */
export function garminSummary(s: GarminStatus): { line: string; action: string | null } {
  if (s.running) return { line: s.progress ? `Envoi en cours : ${s.progress.done} sur ${s.progress.total}.` : 'Envoi en cours.', action: null };
  if (s.total === 0) return { line: 'Aucune séance pour l’instant. Les prochaines partiront toutes seules.', action: null };
  if (s.pending === 0) return { line: `Tes ${s.total} séances sont dans Garmin. Les prochaines partent toutes seules.`, action: null };
  if (s.sent === 0) {
    return s.total === 1
      ? { line: 'Ta séance n’est pas encore dans Garmin.', action: 'Envoyer la séance' }
      : { line: `Aucune de tes ${s.total} séances n’est encore dans Garmin.`, action: `Envoyer tout l’historique (${s.total} séances)` };
  }
  return {
    line: `${s.sent} séance${s.sent > 1 ? 's' : ''} sur ${s.total} ${s.sent > 1 ? 'sont' : 'est'} dans Garmin.`,
    action: s.pending === 1 ? 'Envoyer la séance restante' : `Envoyer les ${s.pending} séances restantes`,
  };
}
