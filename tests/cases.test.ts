import { describe, expect, test } from 'vitest';
import { CASES } from '../src/selftest/cases';
import { runCase, runSelfTest } from '../src/selftest/run';

import { calculate, EMPTY_ENV, formatQuantity, parseStep } from '../src/engine';

describe('a dash with spaces (Revit style) is a setting', () => {
  const show = (src: string, spacedDash: boolean) => {
    const c = calculate(src, EMPTY_ENV, { spacedDash });
    return c.value ? formatQuantity(c.value, 'ftin', parseStep('1/16', 'ftin')!, 'nearest').plain : c.error!.message;
  };
  test('off: spaces mean subtraction', () => {
    expect(show(`12' - 6"`, false)).toBe(`11' 6"`);
    expect(show(`12'-6"`, false)).toBe(`12' 6"`);
  });
  test('on: the dash joins feet to inches, and only to inches', () => {
    expect(show(`12' - 6"`, true)).toBe(`12' 6"`);
    expect(show(`12' - 6 1/2"`, true)).toBe(`12' 6 1/2"`);
    expect(show(`0' - 6"`, true)).toBe(`6"`);
    expect(show(`12' - 6" + 1' - 0"`, true)).toBe(`13' 6"`);
    // Not followed by inches: still a subtraction.
    expect(show(`12' - 6'`, true)).toBe(`6' 0"`);
    expect(show(`12' - 6`, true)).toBe(`6' 0"`);
    expect(show(`12' - 150mm`, true)).toBe(`11' 6 1/8"`);
  });
});

describe('hand-checked examples', () => {
  test.each(CASES.map((c, i) => [i + 1, c.input, c] as const))('%i: %s', (_i, _input, c) => {
    expect(runCase(c)).toBeNull();
  });

  test('there are plenty of them, and the in-app runner agrees', () => {
    expect(CASES.length).toBeGreaterThan(150);
    expect(runSelfTest().failures).toEqual([]);
  });
});
