import { describe, expect, it } from 'vitest';
import { changesOf, draftOf } from './SessionEdit';
import { groupSets } from './SessionSets';
import type { SessionDetail, SessionSet } from '../types';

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

describe('a Pilates or bike session', () => {
  const fw = (id: number, springs: number | null, over: Partial<SessionSet> = {}) => set({ id, exerciseName: 'Footwork talons', reps: 8, weight: null, springs, discipline: 'pilates', ...over });
  const ride = set({ id: 9, exerciseName: 'Vélo d’appartement', reps: null, seconds: 1200, weight: null, discipline: 'cardio' });
  const detail = (sets: SessionSet[]) => ({ sets }) as SessionDetail;

  it('lists springs like a load, once when equal, each set in full when they change', () => {
    expect(groupSets(detail([fw(1, 3), fw(2, 3)]))).toEqual([{ name: 'Footwork talons', line: '8 · 8 · 3 ressorts' }]);
    expect(groupSets(detail([fw(1, 3), fw(2, 2, { reps: 10 })]))).toEqual([{ name: 'Footwork talons', line: '8 · 3 ressorts, 10 · 2 ressorts' }]);
    expect(groupSets(detail([fw(1, null), fw(2, null)]))).toEqual([{ name: 'Footwork talons', line: '8 · 8' }]);
  });

  it('lists the bike in minutes', () => {
    expect(groupSets(detail([ride]))).toEqual([{ name: 'Vélo d’appartement', line: '20 min' }]);
  });

  it('a strength line is unchanged', () => {
    expect(groupSets(detail([set({ id: 1, reps: 12 }), set({ id: 2, reps: 10 })]))).toEqual([{ name: 'Oiseau buste penché', line: '12 · 10 @ 8 kg' }]);
    expect(groupSets(detail([set({ id: 1, reps: 12 }), set({ id: 2, reps: 10, weight: 7.5 })]))).toEqual([{ name: 'Oiseau buste penché', line: '12 @ 8 kg · 10 @ 7,5 kg' }]);
    expect(groupSets(detail([set({ id: 1, reps: null, seconds: 45, weight: null, discipline: 'strength' })]))).toEqual([{ name: 'Oiseau buste penché', line: '45 s' }]);
  });

  it('edits springs where a kilogram set edits kilograms, and the bike in minutes', () => {
    const sets = [fw(1, 3), fw(2, null), ride];
    expect(sets.map(draftOf)).toEqual([{ value: '8', weight: '', springs: '3' }, { value: '8', weight: '', springs: '' }, { value: '20', weight: '' }]);
    const d = sets.map(draftOf);
    expect(changesOf(sets, d)).toEqual([]);
    d[0].springs = '2';
    d[1].springs = '0';
    d[2].value = '25';
    expect(changesOf(sets, d)).toEqual([{ id: 1, reps: 8, weight: null, springs: 2 }, { id: 2, reps: 8, weight: null, springs: 0 }, { id: 9, seconds: 1500, weight: null }]);
    d[0].springs = '';
    expect(changesOf(sets, d)[0]).toEqual({ id: 1, reps: 8, weight: null, springs: null });
    d[0].springs = '6';
    expect(changesOf(sets, d)).toBe('Footwork talons : ressorts à corriger (0 à 5).');
    d[0].springs = '3';
    d[2].value = '601';
    expect(changesOf(sets, d)).toBe('Vélo d’appartement : durée à corriger.');
  });
});
