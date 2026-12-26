import { describe, expect, it } from 'vitest';
import { available } from './equipment';
import { GYM_EXTRAS as SERVER_GYM_EXTRAS } from '../../server/src/equipment.ts';
import { GYM_EXTRAS, type EquipmentProfile } from './types';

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
