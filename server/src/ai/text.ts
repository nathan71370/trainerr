/** Cleaning of the texts a model writes, shared by the analysis and the programme builder. */
import { AiFailure } from './ask.ts';

/** Text written by the model: control characters become spaces, runs of spaces collapse; bounded length (after cleaning). */
export function cleanText(v: unknown, min: number, max: number): string {
  if (typeof v !== 'string') throw new AiFailure('invalid_answer');
  // eslint-disable-next-line no-control-regex
  const t = v.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/ {2,}/g, ' ').trim();
  if (t.length < min || t.length > max) throw new AiFailure('invalid_answer');
  return t;
}
