import { describe, expect, it } from 'vitest';
import { available, switchMode, withExtra } from './equipment';
import { disciplinesFor, startDiscipline } from './library';
import { GYM_EXTRAS as SERVER_GYM_EXTRAS } from '../../server/src/equipment.ts';
import { GYM_EXTRAS, type EquipmentProfile, type Exercise } from './types';

describe('available', () => {
  it('everything is available without a profile or at the gym', () => {
    expect(available(['barbell', 'bench'], null)).toBe(true);
    expect(available(['machine'], { mode: 'gym' })).toBe(true);
  });
  it('home with nothing: bodyweight only', () => {
    const home: EquipmentProfile = { mode: 'home', items: [] };
    expect(available(['bodyweight'], home)).toBe(true);
    expect(available(['dumbbells'], home)).toBe(false);
  });
  it('home: every tag must be owned', () => {
    const home: EquipmentProfile = { mode: 'home', items: ['dumbbells', 'bench'] };
    expect(available(['dumbbells', 'bench'], home)).toBe(true);
    expect(available(['barbell', 'bench'], home)).toBe(false);
    expect(available(['bodyweight', 'bench'], home)).toBe(true);
  });
  it('a personal exercise (no tags) is always available', () => {
    expect(available([], { mode: 'home', items: [] })).toBe(true);
  });
  it('the gym does not include the reformer, the box or the bike', () => {
    expect(available(['reformer'], { mode: 'gym' })).toBe(false);
    expect(available(['reformer'], null)).toBe(false);
    expect(available(['exercise-bike'], { mode: 'gym' })).toBe(false);
    expect(available(['machine'], { mode: 'gym' })).toBe(true);
  });
  it('gym plus the tick', () => {
    const gym: EquipmentProfile = { mode: 'gym', extras: ['reformer'] };
    expect(available(['reformer'], gym)).toBe(true);
    expect(available(['reformer', 'reformer-box'], gym)).toBe(false);
  });
  it('the client and the server share the same gym extras', () => {
    expect([...GYM_EXTRAS]).toEqual([...SERVER_GYM_EXTRAS]);
  });
  it('home checklist', () => {
    const home: EquipmentProfile = { mode: 'home', items: ['reformer', 'reformer-box'] };
    expect(available(['reformer'], home)).toBe(true);
    expect(available(['reformer-box'], home)).toBe(true);
    expect(available(['exercise-bike'], home)).toBe(false);
  });
});

describe('gym extras', () => {
  it('withExtra adds and removes a tick, and leaves { mode: gym } exactly when the last one goes', () => {
    const one = withExtra({ mode: 'gym' }, 'reformer', true);
    expect(one).toEqual({ mode: 'gym', extras: ['reformer'] });
    // kept in GYM_EXTRAS order whatever the tap order
    expect(withExtra(withExtra({ mode: 'gym' }, 'exercise-bike', true), 'reformer', true)).toEqual({ mode: 'gym', extras: ['reformer', 'exercise-bike'] });
    expect(withExtra(one, 'reformer', true)).toEqual({ mode: 'gym', extras: ['reformer'] });
    expect(withExtra({ mode: 'gym', extras: ['reformer', 'reformer-box'] }, 'reformer-box', false)).toEqual({ mode: 'gym', extras: ['reformer'] });
    expect(withExtra(one, 'reformer', false)).toStrictEqual({ mode: 'gym' });
  });
  it('withExtra leaves a home profile alone', () => {
    const home: EquipmentProfile = { mode: 'home', items: ['dumbbells'] };
    expect(withExtra(home, 'reformer', true)).toBe(home);
  });
  it('switchMode: gym to home keeps the extras as items', () => {
    expect(switchMode({ mode: 'gym', extras: ['reformer', 'exercise-bike'] }, 'home')).toEqual({ mode: 'home', items: ['reformer', 'exercise-bike'] });
    expect(switchMode({ mode: 'gym' }, 'home')).toEqual({ mode: 'home', items: [] });
    expect(switchMode(null, 'home')).toEqual({ mode: 'home', items: [] });
  });
  it('switchMode: home to gym keeps the items that are gym extras', () => {
    expect(switchMode({ mode: 'home', items: ['dumbbells', 'reformer', 'bench', 'reformer-box'] }, 'gym')).toEqual({ mode: 'gym', extras: ['reformer', 'reformer-box'] });
    expect(switchMode({ mode: 'home', items: ['dumbbells'] }, 'gym')).toStrictEqual({ mode: 'gym' });
    expect(switchMode(null, 'gym')).toStrictEqual({ mode: 'gym' });
  });
  it('switchMode to the mode already chosen keeps the profile (re-tapping "Salle" keeps the ticks)', () => {
    const gym: EquipmentProfile = { mode: 'gym', extras: ['reformer'] };
    expect(switchMode(gym, 'gym')).toBe(gym);
    const home: EquipmentProfile = { mode: 'home', items: ['dumbbells'] };
    expect(switchMode(home, 'home')).toBe(home);
  });
  it('unticking the reformer leaves strength only', () => {
    const footwork = {
      id: 1, name: 'Footwork', muscles: '', mode: 'reps', weighted: false, unilateral: false, notes: '', media: null, anim: null, builtin: true,
      slug: 'reformer-footwork-heels', group: 'quadriceps', equipment: ['reformer'], discipline: 'pilates', load: 'springs', defaultSprings: 3,
    } satisfies Exercise;
    const ticked = withExtra({ mode: 'gym' }, 'reformer', true);
    expect(disciplinesFor([footwork], ticked)).toEqual(['strength', 'pilates']);
    const unticked = withExtra(ticked, 'reformer', false);
    expect(disciplinesFor([footwork], unticked)).toEqual(['strength']);
    expect(startDiscipline('pilates', ['strength'])).toBe('strength');
  });
});
