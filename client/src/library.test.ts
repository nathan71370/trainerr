import { describe, expect, test } from 'vitest';
import { EQUIPMENT as SERVER_EQUIPMENT, MUSCLE_GROUPS as SERVER_GROUPS } from '../../server/src/catalog/types.ts';
import { KNOWN_ANIMS } from '../../server/src/catalog/anims.ts';
import { EQUIPMENT, MUSCLE_GROUPS } from './types';
import { ANIM_LIST } from './anim/catalog';

describe('exercise library', () => {
  test('the client and the server share the same muscle groups and equipment tags', () => {
    expect([...MUSCLE_GROUPS]).toEqual([...SERVER_GROUPS]);
    expect([...EQUIPMENT]).toEqual([...SERVER_EQUIPMENT]);
  });

  test('the server knows exactly the figures of the client', () => {
    expect([...KNOWN_ANIMS]).toEqual(ANIM_LIST.map((a) => a.slug));
  });
});
