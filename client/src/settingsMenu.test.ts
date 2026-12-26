import { describe, expect, test } from 'vitest';
import {
  aiSummary,
  equipmentSummary,
  gearSummary,
  linkSummary,
  menuPages,
  pushSummary,
  restSummary,
  reviewSummary,
  scheduleSummary,
  settingsMenu,
  tokensSummary,
  type MenuInput,
  type MenuRow,
} from './settingsMenu';

describe('row summaries', () => {
  test('the week: sessions and rest days', () => {
    expect(scheduleSummary([1, 2, 3, 1, 2, null, null])).toBe('5 séances, 2 repos');
    expect(scheduleSummary([1, null, null, null, null, null, null])).toBe('1 séance, 6 repos');
    expect(scheduleSummary([1, 1, 1, 1, 1, 1, 1])).toBe('7 séances');
    expect(scheduleSummary([null, null, null, null, null, null, null])).toBe('Aucune séance prévue');
  });
  test('the rest between sets, in words', () => {
    expect(restSummary(90)).toBe('1 min 30');
    expect(restSummary(60)).toBe('1 min');
    expect(restSummary(180)).toBe('3 min');
    expect(restSummary(125)).toBe('2 min 05');
    expect(restSummary(45)).toBe('45 s');
  });
  test('the equipment: gym, home with what is ticked, or not chosen yet', () => {
    expect(equipmentSummary(null)).toBe('À choisir');
    expect(equipmentSummary({ mode: 'gym' })).toBe('Salle de sport');
    expect(equipmentSummary({ mode: 'home', items: [] })).toBe('Maison, poids du corps');
    expect(equipmentSummary({ mode: 'home', items: ['bench'] })).toBe('Maison, 1 équipement');
    expect(equipmentSummary({ mode: 'home', items: ['bodyweight', 'dumbbells', 'barbell', 'bench', 'pull-up-bar', 'bands', 'kettlebell'] })).toBe('Maison, 6 équipements');
  });
  test('bars and discs: every disc counted', () => {
    expect(gearSummary({ barbell: 20, ezBar: 7, dumbbell: 2, plates: [{ kg: 10, count: 4 }, { kg: 5, count: 4 }, { kg: 2.5, count: 4 }] })).toBe('3 barres, 12 disques');
    expect(gearSummary({ barbell: 20, ezBar: null, dumbbell: null, plates: [{ kg: 10, count: 1 }] })).toBe('1 barre, 1 disque');
    expect(gearSummary({ barbell: null, ezBar: null, dumbbell: 0, plates: [] })).toBe('1 barre');
    expect(gearSummary({ barbell: null, ezBar: null, dumbbell: null, plates: [{ kg: 5, count: 2 }] })).toBe('2 disques');
    expect(gearSummary({ barbell: null, ezBar: null, dumbbell: null, plates: [] })).toBe('À renseigner');
  });
  test('the AI key: its last characters only', () => {
    expect(aiSummary({ provider: 'anthropic', keyLast4: '1234', baseUrl: null, model: null })).toBe('Clé ·· 1234');
    expect(aiSummary(null)).toBe('Aucune clé');
  });
  test('the weekly review: when it comes', () => {
    expect(reviewSummary({ mode: 'off', weekday: 6, hour: 9 })).toBe('Jamais');
    expect(reviewSummary({ mode: 'after_last', weekday: 6, hour: 9 })).toBe('Après la dernière séance');
    expect(reviewSummary({ mode: 'fixed', weekday: 6, hour: 9 })).toBe('Dimanche à 9 h');
    expect(reviewSummary({ mode: 'fixed', weekday: 0, hour: 18 })).toBe('Lundi à 18 h');
  });
  test('a connection, tokens, notifications', () => {
    expect(linkSummary({ available: true, connected: true })).toBe('Connecté');
    expect(linkSummary({ available: true, connected: false })).toBe('Non connecté');
    expect(linkSummary({ available: false, connected: false })).toBe('Non disponible');
    expect(tokensSummary(0)).toBe('Aucun jeton');
    expect(tokensSummary(1)).toBe('1 jeton');
    expect(tokensSummary(2)).toBe('2 jetons');
    expect(pushSummary(true)).toBe('Activées sur cet appareil');
    expect(pushSummary(false)).toBe('Désactivées');
  });
});

const base: MenuInput = {
  authMode: 'none',
  name: 'Moi',
  accountHref: null,
  schedule: [1, 2, null, 1, 2, null, null],
  restSeconds: 90,
  equipment: { mode: 'gym' },
  gear: { barbell: null, ezBar: null, dumbbell: null, plates: [] },
  ai: { configured: false },
  push: false,
};
const signedIn: MenuInput = { ...base, authMode: 'oidc', name: 'Camille', accountHref: 'https://auth.example/account', push: true, pushOn: true };
const titles = (m: MenuInput) => settingsMenu(m).map((g) => g.title);
const labels = (m: MenuInput, title: string) => settingsMenu(m).find((g) => g.title === title)?.rows.map((r) => r.label);
const row = (m: MenuInput, label: string) => settingsMenu(m).flatMap((g) => g.rows).find((r) => r.label === label) as Extract<MenuRow, { kind: 'page' }> | undefined;

describe('settingsMenu', () => {
  test('without sign-in: no account group', () => {
    expect(titles(base)).toEqual(['Entraînement', 'Coach', 'Connexions']);
    expect(labels(base, 'Entraînement')).toEqual(['Programme de la semaine', 'Repos entre les séries', 'Matériel', 'Barres et disques']);
    expect(row(base, 'Programme de la semaine')?.state).toBe('4 séances, 3 repos');
    expect(row(base, 'Repos entre les séries')?.state).toBe('1 min 30');
    expect(row(base, 'Barres et disques')?.state).toBe('À renseigner');
  });

  test('signed in: the name, the notifications, the account page and the way out', () => {
    expect(titles(signedIn)).toEqual(['Entraînement', 'Coach', 'Connexions', 'Compte']);
    expect(labels(signedIn, 'Compte')).toEqual(['Nom affiché', 'Notifications', 'Mon compte', 'Se déconnecter']);
    expect(row(signedIn, 'Nom affiché')?.state).toBe('Camille');
    expect(row(signedIn, 'Notifications')?.state).toBe('Activées sur cet appareil');
    expect(settingsMenu(signedIn).at(-1)?.rows[2]).toEqual({ kind: 'account', label: 'Mon compte', href: 'https://auth.example/account' });
  });
  test('signed in, a server that cannot notify and a provider without account page: neither row', () => {
    expect(labels({ ...signedIn, push: false, accountHref: null }, 'Compte')).toEqual(['Nom affiché', 'Se déconnecter']);
  });
  test('the notifications row waits for the device before saying anything', () => {
    expect(row({ ...signedIn, pushOn: undefined }, 'Notifications')?.state).toBe('');
    expect(row({ ...signedIn, pushOn: false }, 'Notifications')?.state).toBe('Désactivées');
  });

  test('no key: the review row is there but leads nowhere', () => {
    expect(row(base, 'Service d’IA')).toMatchObject({ state: 'Aucune clé' });
    expect(row(base, 'Bilan de la semaine')).toMatchObject({ state: 'Ajoute d’abord une clé', disabled: true });
    expect(menuPages(settingsMenu(base))).not.toContain('review');
  });
  test('a key: its end, and when the review comes', () => {
    const m: MenuInput = { ...base, ai: { configured: true }, aiSaved: { provider: 'openai', keyLast4: 'ghij', baseUrl: 'https://ai.example/v1', model: 'm' }, review: { mode: 'fixed', weekday: 6, hour: 9 } };
    expect(row(m, 'Service d’IA')?.state).toBe('Clé ·· ghij');
    expect(row(m, 'Bilan de la semaine')).toEqual({ kind: 'page', page: 'review', label: 'Bilan de la semaine', state: 'Dimanche à 9 h' });
  });
  test('a key known to the app but not read yet: both rows open, without a state', () => {
    const m: MenuInput = { ...base, ai: { configured: true } };
    expect(row(m, 'Service d’IA')?.state).toBe('');
    expect(row(m, 'Bilan de la semaine')).toMatchObject({ state: '' });
    expect(row(m, 'Bilan de la semaine')?.disabled).toBeUndefined();
  });
  test('the key just deleted on its page wins over what the app knew', () => {
    const m: MenuInput = { ...base, ai: { configured: true }, aiSaved: null };
    expect(row(m, 'Service d’IA')?.state).toBe('Aucune clé');
    expect(row(m, 'Bilan de la semaine')?.disabled).toBe(true);
  });
  test('the coach switched off on the server: one row that says so, no review', () => {
    expect(labels({ ...base, ai: null }, 'Coach')).toEqual(['Service d’IA']);
    expect(row({ ...base, ai: null }, 'Service d’IA')?.state).toBe('Désactivé sur ce serveur');
  });

  test('connections: their state once read, nothing before', () => {
    expect(row(base, 'Google Health')?.state).toBe('');
    const m: MenuInput = { ...base, googleHealth: { available: true, connected: true }, garmin: { available: false, connected: false }, mcpTokens: 2 };
    expect(row(m, 'Google Health')?.state).toBe('Connecté');
    expect(row(m, 'Garmin Connect')?.state).toBe('Non disponible');
    expect(row(m, 'Assistants (MCP)')?.state).toBe('2 jetons');
  });
  test('a connection that could not be read has no row, and the group goes with its last row', () => {
    expect(labels({ ...base, garmin: null }, 'Connexions')).toEqual(['Google Health', 'Balance Renpho', 'Assistants (MCP)']);
    expect(titles({ ...base, garmin: null, googleHealth: null, renpho: null, mcpTokens: null })).toEqual(['Entraînement', 'Coach']);
  });

  test('the Renpho row sits right after Google Health, with its state once read', () => {
    expect(labels(base, 'Connexions')).toEqual(['Google Health', 'Balance Renpho', 'Garmin Connect', 'Assistants (MCP)']);
    expect(row(base, 'Balance Renpho')?.state).toBe('');
    expect(row({ ...base, renpho: { available: true, connected: true } }, 'Balance Renpho')?.state).toBe('Connecté');
    expect(row({ ...base, renpho: { available: false, connected: false } }, 'Balance Renpho')?.state).toBe('Non disponible');
  });

  test('the pages, in menu order: the first one is the page open on a wide screen', () => {
    expect(menuPages(settingsMenu(signedIn))).toEqual(['schedule', 'rest', 'equipment', 'gear', 'ai', 'google-health', 'renpho', 'garmin', 'mcp', 'name', 'notifications']);
  });
});
