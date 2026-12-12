/** Gamification: XP per session and level thresholds. */

export const SESSION_BASE_XP = 50;
export const SET_XP = 10;

export function sessionXp({ setsDone }: { setsDone: number }): number {
  return SESSION_BASE_XP + SET_XP * Math.max(0, Math.floor(setsDone));
}

/** Cumulative XP needed to reach level `level` (level 1 = 0 XP). */
export function xpToReach(level: number): number {
  const l = Math.max(1, Math.floor(level));
  return (100 * (l - 1) * l) / 2;
}

export interface LevelInfo {
  level: number;
  /** XP earned within the current level */
  levelXp: number;
  /** XP of the current level (to reach the next one) */
  levelNeeded: number;
}

export function levelFor(totalXp: number): LevelInfo {
  const xp = Math.max(0, totalXp);
  let level = 1;
  while (xpToReach(level + 1) <= xp) level++;
  return { level, levelXp: xp - xpToReach(level), levelNeeded: xpToReach(level + 1) - xpToReach(level) };
}
