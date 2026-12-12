import type { Workout } from './types';

/** The workouts that can be started instead of today's (all of them, on a rest day). */
export function otherWorkouts(workouts: Workout[], todayWorkoutId: number | null): Workout[] {
  return workouts.filter((w) => w.id !== todayWorkoutId);
}
