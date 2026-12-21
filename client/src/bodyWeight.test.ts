import { describe, expect, test } from 'vitest';
import { bodyKgText, parseBodyKg } from './bodyWeight';

describe('body weight typed by hand', () => {
  test('comma or point, one decimal kept', () => {
    expect([parseBodyKg('72,4'), parseBodyKg('72.44'), parseBodyKg(' 80 '), parseBodyKg('20'), parseBodyKg('400')]).toEqual([72.4, 72.4, 80, 20, 400]);
  });

  test('what is not a body weight is refused', () => {
    for (const t of ['', 'abc', '19,9', '401', '-70', '72 kg', '7 2']) expect(parseBodyKg(t), t).toBeNull();
  });

  test('written back the French way', () => {
    expect([bodyKgText(72.4), bodyKgText(80), bodyKgText(72.44)]).toEqual(['72,4', '80', '72,4']);
  });
});
