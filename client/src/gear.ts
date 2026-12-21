/** The « Barres et disques » form: text fields to the gear the server stores, and back. */
import { kgText } from './plates';
import type { Gear } from './types';

export const MAX_PLATE_LINES = 20;

/** A number typed the French or the English way (« 1,25 », « 1.25 »); null when empty or not a number. */
export function parseDecimal(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export interface GearForm {
  barbell: string;
  ezBar: string;
  dumbbell: string;
  plates: { kg: string; count: string }[];
}

const text = (kg: number | null) => (kg === null ? '' : kgText(kg));

export function formOf(gear: Gear): GearForm {
  return { barbell: text(gear.barbell), ezBar: text(gear.ezBar), dumbbell: text(gear.dumbbell), plates: gear.plates.map((p) => ({ kg: kgText(p.kg), count: String(p.count) })) };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * The gear of a form, as the server accepts it (same limits as server/src/gear.ts), or the sentence saying what is wrong.
 * An empty bar field = no such bar; a disc line left entirely empty is dropped; two lines of the same weight are added up.
 */
export function gearOf(form: GearForm): Gear | string {
  const bar = (value: string): number | null | undefined => {
    if (value.trim() === '') return null;
    const n = parseDecimal(value);
    return n !== null && n <= 50 ? round2(n) : undefined;
  };
  const barbell = bar(form.barbell);
  const ezBar = bar(form.ezBar);
  const dumbbell = bar(form.dumbbell);
  if (barbell === undefined || ezBar === undefined || dumbbell === undefined) return 'Le poids d’une barre va de 0 à 50 kg.';
  const counts = new Map<number, number>();
  for (const line of form.plates) {
    if (line.kg.trim() === '' && line.count.trim() === '') continue;
    const kg = parseDecimal(line.kg);
    if (kg === null || kg < 0.25 || kg > 50) return 'Un disque pèse entre 0,25 et 50 kg.';
    const count = /^\d+$/.test(line.count.trim()) ? Number(line.count.trim()) : 0;
    if (count < 1 || count > 40) return `Disques de ${kgText(kg)} kg : indique combien tu en as, de 1 à 40.`;
    const total = (counts.get(round2(kg)) ?? 0) + count;
    if (total > 40) return `Disques de ${kgText(kg)} kg : 40 au plus.`;
    counts.set(round2(kg), total);
  }
  if (counts.size > MAX_PLATE_LINES) return `${MAX_PLATE_LINES} poids de disques différents au plus.`;
  return { barbell, ezBar, dumbbell, plates: [...counts.entries()].map(([kg, count]) => ({ kg, count })).sort((a, b) => b.kg - a.kg) };
}
