// The Settings menu: which rows exist in the current mode and the short state each one shows. Pure helpers.
import type { AiSettings, ReviewSettings } from './ai';
import { WEEKDAYS, type EquipmentProfile, type Gear, type GarminStatus, type GoogleHealthStatus, type RenphoStatus } from './types';

/** One page of Settings, opened from its row of the menu. */
export const SETTINGS_PAGES = ['schedule', 'rest', 'equipment', 'gear', 'ai', 'review', 'google-health', 'renpho', 'garmin', 'mcp', 'name', 'notifications'] as const;
export type SettingsPage = (typeof SETTINGS_PAGES)[number];

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** « 5 séances, 2 repos » */
export function scheduleSummary(schedule: (number | null)[]): string {
  const sessions = schedule.filter((d) => d !== null).length;
  const rest = schedule.length - sessions;
  if (sessions === 0) return 'Aucune séance prévue';
  return rest === 0 ? count(sessions, 'séance', 'séances') : `${count(sessions, 'séance', 'séances')}, ${rest} repos`;
}

/** « 1 min 30 », « 2 min », « 45 s » */
export function restSummary(seconds: number): string {
  const min = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (min === 0) return `${s} s`;
  return s === 0 ? `${min} min` : `${min} min ${String(s).padStart(2, '0')}`;
}

/** « Salle de sport », « Maison, 6 équipements » */
export function equipmentSummary(profile: EquipmentProfile | null): string {
  if (!profile) return 'À choisir';
  if (profile.mode === 'gym') return 'Salle de sport';
  // bodyweight always counts and is never in the list of what was ticked
  const owned = profile.items.filter((t) => t !== 'bodyweight').length;
  return owned === 0 ? 'Maison, poids du corps' : `Maison, ${count(owned, 'équipement', 'équipements')}`;
}

/** « 3 barres, 12 disques » */
export function gearSummary(gear: Gear): string {
  const bars = [gear.barbell, gear.ezBar, gear.dumbbell].filter((kg) => kg !== null).length;
  const plates = gear.plates.reduce((sum, p) => sum + p.count, 0);
  const parts = [bars > 0 ? count(bars, 'barre', 'barres') : null, plates > 0 ? count(plates, 'disque', 'disques') : null].filter((p): p is string => p !== null);
  return parts.length === 0 ? 'À renseigner' : parts.join(', ');
}

/** « Clé ·· 1234 » */
export const aiSummary = (saved: AiSettings | null): string => (saved ? `Clé ·· ${saved.keyLast4}` : 'Aucune clé');

/** « Après la dernière séance », « Dimanche à 9 h », « Jamais » */
export function reviewSummary(s: Pick<ReviewSettings, 'mode' | 'weekday' | 'hour'>): string {
  if (s.mode === 'off') return 'Jamais';
  if (s.mode === 'after_last') return 'Après la dernière séance';
  return `${WEEKDAYS[s.weekday] ?? 'Jour fixe'} à ${s.hour} h`;
}

export const linkSummary = (s: { available: boolean; connected: boolean }): string => (!s.available ? 'Non disponible' : s.connected ? 'Connecté' : 'Non connecté');

export const tokensSummary = (n: number): string => (n === 0 ? 'Aucun jeton' : count(n, 'jeton', 'jetons'));

export const pushSummary = (on: boolean): string => (on ? 'Activées sur cet appareil' : 'Désactivées');

/**
 * What the menu is drawn from. For what is read after the screen opens: `undefined` = not known yet (the row is
 * there, without its state), `null` = could not be read (no row, as its page would be empty).
 */
export interface MenuInput {
  authMode: 'none' | 'oidc';
  name: string;
  accountHref: string | null;
  schedule: (number | null)[];
  restSeconds: number;
  equipment: EquipmentProfile | null;
  gear: Gear;
  /** `boot.ai`: null when the server has the coach switched off */
  ai: { configured: boolean } | null;
  /** the saved key; `undefined` while it loads, `null` when there is none */
  aiSaved?: AiSettings | null;
  review?: Pick<ReviewSettings, 'mode' | 'weekday' | 'hour'>;
  googleHealth?: Pick<GoogleHealthStatus, 'available' | 'connected'> | null;
  renpho?: Pick<RenphoStatus, 'available' | 'connected'> | null;
  garmin?: Pick<GarminStatus, 'available' | 'connected'> | null;
  mcpTokens?: number | null;
  /** the server can send notifications (`boot.push`) */
  push: boolean;
  /** this device receives them; `undefined` while it is checked */
  pushOn?: boolean;
}

export type MenuRow =
  | { kind: 'page'; page: SettingsPage; label: string; state: string; disabled?: boolean }
  | { kind: 'account'; label: string; href: string }
  | { kind: 'logout'; label: string };

export interface MenuGroup {
  title: string;
  rows: MenuRow[];
}

/** The groups of the menu, in order, with only the rows that apply. */
export function settingsMenu(m: MenuInput): MenuGroup[] {
  const page = (id: SettingsPage, label: string, state: string, disabled?: boolean): MenuRow => ({ kind: 'page', page: id, label, state, ...(disabled ? { disabled } : {}) });
  const groups: MenuGroup[] = [
    {
      title: 'Entraînement',
      rows: [
        page('schedule', 'Programme de la semaine', scheduleSummary(m.schedule)),
        page('rest', 'Repos entre les séries', restSummary(m.restSeconds)),
        page('equipment', 'Matériel', equipmentSummary(m.equipment)),
        page('gear', 'Barres et disques', gearSummary(m.gear)),
      ],
    },
  ];

  const coach: MenuRow[] = [];
  if (!m.ai) coach.push(page('ai', 'Service d’IA', 'Désactivé sur ce serveur'));
  else {
    // the saved key once read; before that, what the app already knows
    const hasKey = m.aiSaved !== undefined ? m.aiSaved !== null : m.ai.configured;
    coach.push(page('ai', 'Service d’IA', m.aiSaved ? aiSummary(m.aiSaved) : hasKey ? '' : aiSummary(null)));
    coach.push(hasKey ? page('review', 'Bilan de la semaine', m.review ? reviewSummary(m.review) : '') : page('review', 'Bilan de la semaine', 'Ajoute d’abord une clé', true));
  }
  groups.push({ title: 'Coach', rows: coach });

  const links: MenuRow[] = [];
  if (m.googleHealth !== null) links.push(page('google-health', 'Google Health', m.googleHealth ? linkSummary(m.googleHealth) : ''));
  if (m.renpho !== null) links.push(page('renpho', 'Balance Renpho', m.renpho ? linkSummary(m.renpho) : ''));
  if (m.garmin !== null) links.push(page('garmin', 'Garmin Connect', m.garmin ? linkSummary(m.garmin) : ''));
  if (m.mcpTokens !== null) links.push(page('mcp', 'Assistants (MCP)', m.mcpTokens === undefined ? '' : tokensSummary(m.mcpTokens)));
  if (links.length > 0) groups.push({ title: 'Connexions', rows: links });

  if (m.authMode === 'oidc') {
    const account: MenuRow[] = [page('name', 'Nom affiché', m.name)];
    if (m.push) account.push(page('notifications', 'Notifications', m.pushOn === undefined ? '' : pushSummary(m.pushOn)));
    if (m.accountHref) account.push({ kind: 'account', label: 'Mon compte', href: m.accountHref });
    account.push({ kind: 'logout', label: 'Se déconnecter' });
    groups.push({ title: 'Compte', rows: account });
  }
  return groups;
}

/** The pages the menu leads to, in order (a disabled row leads nowhere). */
export const menuPages = (groups: MenuGroup[]): SettingsPage[] =>
  groups.flatMap((g) => g.rows).flatMap((r) => (r.kind === 'page' && !r.disabled ? [r.page] : []));
