import { describe, expect, it } from 'vitest';
import { changesOf, draftOf } from './SessionEdit';
import type { SessionSet } from '../types';

const set = (over: Partial<SessionSet>): SessionSet => ({ id: 1, exerciseId: 1, exerciseName: 'Oiseau buste penché', setIndex: 0, reps: 12, seconds: null, weight: 8, springs: null, doneAt: null, ...over });

describe('correcting a finished session', () => {
  const sets = [set({ id: 1 }), set({ id: 2, setIndex: 1, weight: 7.5 }), set({ id: 3, exerciseName: 'Gainage', reps: null, seconds: 45, weight: null })];
  const drafts = () => sets.map(draftOf);

  it('shows the values as typed in French', () => {
    expect(drafts()).toEqual([{ value: '12', weight: '8' }, { value: '12', weight: '7,5' }, { value: '45', weight: '' }]);
  });

  it('sends nothing when nothing changed', () => {
    expect(changesOf(sets, drafts())).toEqual([]);
  });

  it('sends only the sets that changed, comma or dot for the load', () => {
    const d = drafts();
    d[0].weight = '6,5';
    d[2].value = '60';
    expect(changesOf(sets, d)).toEqual([{ id: 1, reps: 12, weight: 6.5 }, { id: 3, seconds: 60, weight: null }]);
    d[0].weight = '6.5';
    expect(changesOf(sets, d)).toEqual([{ id: 1, reps: 12, weight: 6.5 }, { id: 3, seconds: 60, weight: null }]);
  });

  it('an empty load or zero means no load', () => {
    const d = drafts();
    d[0].weight = '';
    d[1].weight = '0';
    expect(changesOf(sets, d)).toEqual([{ id: 1, reps: 12, weight: null }, { id: 2, reps: 12, weight: null }]);
  });

  it('names the exercise when a value cannot be read', () => {
    const d = drafts();
    d[0].value = 'douze';
    expect(changesOf(sets, d)).toBe('Oiseau buste penché : nombre de répétitions à corriger.');
    d[0].value = '12';
    d[1].weight = '-4';
    expect(changesOf(sets, d)).toBe('Oiseau buste penché : charge à corriger.');
    d[1].weight = '8';
    d[2].value = '';
    expect(changesOf(sets, d)).toBe('Gainage : durée à corriger.');
  });
});
