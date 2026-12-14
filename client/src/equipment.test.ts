import { describe, expect, it } from 'vitest';
import { available } from './equipment';
import type { EquipmentProfile } from './types';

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
});
