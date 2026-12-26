import { describe, expect, test } from 'vitest';
import { bend } from './poses';

describe('bend', () => {
  test('ends too far apart: the limb is straight, pointing at the far end', () => {
    expect(bend([0, 0], [100, 0], 40, 38, [0, -10])).toEqual([40, 0]);
  });

  test('the joint goes to the side of `toward`, on either side', () => {
    // 3-4-5 triangle: segments 5 and 5 on a base of 8, the joint 3 off the base
    expect(bend([0, 0], [8, 0], 5, 5, [4, -10])).toEqual([4, -3]);
    expect(bend([0, 0], [8, 0], 5, 5, [4, 10])).toEqual([4, 3]);
  });

  test('ends on the same point: the joint is that point, never NaN', () => {
    expect(bend([20, 30], [20, 30], 40, 38, [0, 0])).toEqual([20, 30]);
  });
});
