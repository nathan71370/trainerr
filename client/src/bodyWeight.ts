/** Body weight: what is typed, and how it is written out. */
import { parseDecimal } from './gear';

export const MIN_BODY_KG = 20;
export const MAX_BODY_KG = 400;

/** The weight typed (« 72,4 » or « 72.4 »), one decimal kept; null when it is not a body weight (20 to 400 kg). */
export function parseBodyKg(text: string): number | null {
  const n = parseDecimal(text);
  if (n === null) return null;
  const kg = Math.round(n * 10) / 10;
  return kg >= MIN_BODY_KG && kg <= MAX_BODY_KG ? kg : null;
}

/** « 72,4 »: one decimal at most, French comma, without the unit. */
export function bodyKgText(kg: number): string {
  return String(Math.round(kg * 10) / 10).replace('.', ',');
}
